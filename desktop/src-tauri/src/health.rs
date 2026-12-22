//! Keeps the window from staying empty: notices a dead webview and brings
//! the page back.
//!
//! The webview's processes are separate from this one. When one of them dies
//! (out of memory, a GPU driver or runtime problem, a sleep/resume cycle),
//! this process, its tray icon and the native window live on, and all the
//! window still shows is its background color. wry reports that nowhere on
//! Windows and Linux, so the hooks are installed here. Two recoveries exist:
//!
//! - `Reload`: only the page's own process died; the webview starts a new
//!   one on reload.
//! - `Rebuild`: the whole webview is gone (WebView2's browser process), every
//!   call on it fails, and only a new window helps.
//!
//! Either way the page's session cache restores the open files.
//! See docs/desktop.md → "Recovering an empty window".
use std::io::Write;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

use crate::state::AppState;
use crate::{settings, windows};

/// Written next to `settings.json`; the tray's "Open Config Folder" leads
/// there.
const LOG_NAME: &str = "webview-failures.log";

/// Automatic recoveries allowed per `RETRY_WINDOW`. A page that dies again
/// right after its session is restored (a file too big for memory) would
/// otherwise crash and reload forever; after that it waits for the person to
/// open the window.
const MAX_RETRIES: usize = 3;
const RETRY_WINDOW: Duration = Duration::from_secs(600);

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Recovery {
    Reload,
    #[cfg_attr(not(windows), allow(dead_code))]
    Rebuild,
}

/// The replaced window's bounds, in physical pixels, and maximized state.
struct Geometry {
    bounds: Option<(f64, f64, f64, f64)>,
    maximized: bool,
}

#[derive(Default)]
pub struct Health {
    /// A main-window recovery put off until the window is next opened.
    pending: Mutex<Option<Recovery>>,
    retries: Mutex<Vec<Instant>>,
    /// The main page reported its first paint (`commands::app_ready`) since
    /// the last recovery, so a missing `#toolbar` is a fault, not a page
    /// still loading.
    page_ready: AtomicBool,
    /// Set from destroying the main window until its replacement exists;
    /// `main.rs` must not take the moment without windows for a quit.
    rebuilding: AtomicBool,
    geometry: Mutex<Option<Geometry>>,
}

impl Health {
    pub fn is_rebuilding(&self) -> bool {
        self.rebuilding.load(Ordering::Relaxed)
    }

    pub fn page_ready(&self) {
        self.page_ready.store(true, Ordering::Relaxed);
    }
}

/// Whether another automatic recovery is allowed at `now`; counts it if so.
fn take_retry(retries: &mut Vec<Instant>, now: Instant) -> bool {
    retries.retain(|t| now.duration_since(*t) < RETRY_WINDOW);
    if retries.len() >= MAX_RETRIES {
        return false;
    }
    retries.push(now);
    true
}

/// One line per incident. Without it an empty window leaves no trace of
/// which process died or why.
pub fn log(app: &AppHandle, message: &str) {
    let dir = settings::config_dir(app);
    let _ = std::fs::create_dir_all(&dir);
    let seconds = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(dir.join(LOG_NAME)) {
        let _ = writeln!(file, "{seconds} v{} {message}", env!("CARGO_PKG_VERSION"));
    }
}

/// Installs the platform's "a webview process died" hook. macOS needs none
/// here: its hook is app-wide (`main.rs`).
pub fn watch(window: &WebviewWindow) {
    let app = window.app_handle().clone();
    let label = window.label().to_string();
    #[cfg(windows)]
    let _ = window.with_webview(move |webview| {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        use webview2_com::ProcessFailedEventHandler;
        use ::windows::core::Interface;

        let handler = ProcessFailedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
            unsafe { args.ProcessFailedKind(&mut kind)? };
            let (mut reason, mut exit_code) = (COREWEBVIEW2_PROCESS_FAILED_REASON::default(), 0);
            if let Ok(args2) = args.cast::<ICoreWebView2ProcessFailedEventArgs2>() {
                unsafe {
                    let _ = args2.Reason(&mut reason);
                    let _ = args2.ExitCode(&mut exit_code);
                }
            }
            let detail = format!("process failed: kind={} reason={} exit={exit_code:#x}", kind.0, reason.0);
            // WebView2 restarts every other process (GPU, utility, ...) by
            // itself, and an unresponsive page is usually just a busy one.
            let recovery = match kind {
                COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => Some(Recovery::Rebuild),
                COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED => Some(Recovery::Reload),
                _ => None,
            };
            match recovery {
                Some(recovery) => failed(&app, &label, recovery, &detail),
                None => log(&app, &format!("{label}: {detail}")),
            }
            Ok(())
        }));
        let mut token = 0;
        unsafe {
            if let Ok(core) = webview.controller().CoreWebView2() {
                let _ = core.add_ProcessFailed(&handler, &mut token);
            }
        }
    });
    #[cfg(target_os = "linux")]
    let _ = window.with_webview(move |webview| {
        use webkit2gtk::WebViewExt;
        webview.inner().connect_web_process_terminated(move |_, reason| {
            failed(&app, &label, Recovery::Reload, &format!("web process terminated: {reason:?}"));
        });
    });
    #[cfg(target_os = "macos")]
    let _ = (app, label);
}

/// A webview process of window `label` died. Recovers right away where that
/// is safe, else leaves it to `on_shown`.
pub fn failed(app: &AppHandle, label: &str, recovery: Recovery, detail: &str) {
    let state = app.state::<AppState>();
    if state.is_quitting.load(Ordering::Relaxed) || state.health.is_rebuilding() {
        return;
    }
    log(app, &format!("{label}: {detail} -> {recovery:?}"));
    let retry = take_retry(&mut state.health.retries.lock().expect("retries poisoned"), Instant::now());
    if label != windows::MAIN {
        // The chat window belongs to the main one: a rebuild takes it along,
        // and the main window reports the same browser process itself.
        if retry && recovery == Recovery::Reload {
            let (app, label) = (app.clone(), label.to_string());
            std::thread::spawn(move || app.get_webview_window(&label).map(|w| w.reload()));
        }
        return;
    }
    // A new window can't take the place of one parked in the tray without
    // popping up, so that waits until the person opens it.
    let visible = app.get_webview_window(label).is_some_and(|w| w.is_visible().unwrap_or(false));
    if retry && (recovery == Recovery::Reload || visible) {
        recover(app, recovery);
    } else {
        *state.health.pending.lock().expect("pending poisoned") = Some(recovery);
    }
}

/// Runs on its own thread: callers are webview callbacks and event handlers
/// on the main thread, where creating a window deadlocks on Windows
/// (tauri-apps/wry#583).
pub fn recover(app: &AppHandle, recovery: Recovery) {
    let app = app.clone();
    std::thread::spawn(move || {
        let state = app.state::<AppState>();
        let health = &state.health;
        health.page_ready.store(false, Ordering::Relaxed);
        let window = app.get_webview_window(windows::MAIN);
        if recovery == Recovery::Reload {
            if let Some(window) = window {
                let _ = window.reload();
            }
            return;
        }
        if health.rebuilding.swap(true, Ordering::Relaxed) {
            return;
        }
        let Some(window) = window else {
            finish_rebuild(&app);
            return;
        };
        // In picture-in-picture the full window's own bounds were set aside.
        let geometry = if state.pip_active.swap(false, Ordering::Relaxed) {
            Geometry {
                bounds: *state.full_prev.lock().expect("full_prev poisoned"),
                maximized: state.full_was_maximized.load(Ordering::Relaxed),
            }
        } else {
            let maximized = window.is_maximized().unwrap_or(false);
            let bounds = match (window.outer_position(), window.inner_size()) {
                (Ok(p), Ok(s)) if !maximized && !window.is_minimized().unwrap_or(false) => {
                    Some((p.x as f64, p.y as f64, s.width as f64, s.height as f64))
                }
                _ => None,
            };
            Geometry { bounds, maximized }
        };
        *health.geometry.lock().expect("geometry poisoned") = Some(geometry);
        // The label is free again once the window is gone: `on_destroyed`.
        if window.destroy().is_err() {
            health.rebuilding.store(false, Ordering::Relaxed);
        }
    });
}

/// The main window was destroyed; creates its replacement if that was
/// `recover`'s doing.
pub fn on_destroyed(app: &AppHandle) {
    if app.state::<AppState>().health.is_rebuilding() {
        let app = app.clone();
        std::thread::spawn(move || finish_rebuild(&app));
    }
}

fn finish_rebuild(app: &AppHandle) {
    let state = app.state::<AppState>();
    windows::create_main(app, None);
    let geometry = state.health.geometry.lock().expect("geometry poisoned").take();
    if let (Some(window), Some(geometry)) = (app.get_webview_window(windows::MAIN), geometry) {
        if let Some((x, y, w, h)) = geometry.bounds {
            let _ = window.set_position(PhysicalPosition::new(x, y));
            let _ = window.set_size(PhysicalSize::new(w, h));
        }
        if geometry.maximized {
            let _ = window.maximize();
        }
    }
    state.health.rebuilding.store(false, Ordering::Relaxed);
}

/// The person opened the main window (tray, second launch): the one moment an
/// empty window gets noticed, so the page has to prove it is there.
pub fn on_shown(app: &AppHandle, window: &WebviewWindow) {
    let health = &app.state::<AppState>().health;
    if let Some(recovery) = health.pending.lock().expect("pending poisoned").take() {
        recover(app, recovery);
        return;
    }
    if !health.page_ready.load(Ordering::Relaxed) {
        return;
    }
    // No answer means a busy page (a large file parsing) and is left alone:
    // reloading would throw that work away.
    let app = app.clone();
    let _ = window.eval_with_callback(
        "document.readyState !== 'complete' || !!document.getElementById('toolbar')",
        move |answer| {
            if answer == "false" {
                failed(&app, windows::MAIN, Recovery::Reload, "page has no content");
            }
        },
    );
}

/// Makes WebView2 present the page again. Hiding a Tauri window doesn't tell
/// the webview inside, so after a long time in the tray (sleep, a graphics
/// reset, a monitor change) it can come back without drawing anything;
/// switching its visibility off and on starts it over. A controller that
/// refuses has lost its browser process.
#[cfg(windows)]
pub fn redraw(app: &AppHandle, window: &WebviewWindow) {
    let app = app.clone();
    let _ = window.with_webview(move |webview| {
        let controller = webview.controller();
        let result = unsafe { controller.SetIsVisible(false).and_then(|_| controller.SetIsVisible(true)) };
        if let Err(err) = result {
            failed(&app, windows::MAIN, Recovery::Rebuild, &format!("webview unusable: {err}"));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::{take_retry, MAX_RETRIES, RETRY_WINDOW};
    use std::time::{Duration, Instant};

    #[test]
    fn automatic_recoveries_are_limited_per_window() {
        let start = Instant::now();
        let mut retries = Vec::new();
        for _ in 0..MAX_RETRIES {
            assert!(take_retry(&mut retries, start));
        }
        assert!(!take_retry(&mut retries, start + Duration::from_secs(1)));
        assert!(take_retry(&mut retries, start + RETRY_WINDOW));
    }
}
