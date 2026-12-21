mod local_console;
use std::sync::{Arc, Mutex};
use tauri::{Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[derive(Default)]
struct Destination(Arc<Mutex<Option<Url>>>);

#[tauri::command]
fn client_platform() -> &'static str {
    if cfg!(target_os = "ios") {
        "ios"
    } else {
        "macos"
    }
}

#[tauri::command]
async fn connect_console(window: WebviewWindow, host: Option<String>) -> Result<(), String> {
    let current = window
        .url()
        .map_err(|_| String::from("无法读取当前窗口。"))?;
    if !local_console::is_launcher(&current) {
        return Err("只能从应用连接页发起连接。".into());
    }
    let target = if cfg!(target_os = "ios") {
        local_console::tailnet_url(host.as_deref().unwrap_or(""))
            .ok_or_else(|| String::from("请输入已有 AI Team 的 Tailscale HTTPS 地址。"))?
    } else {
        tauri::async_runtime::spawn_blocking(local_console::probe)
            .await
            .map_err(|_| String::from("无法检查本机服务。"))??;
        local_console::console_url()
    };
    let selected = window.state::<Destination>();
    *selected
        .0
        .lock()
        .map_err(|_| String::from("无法选择连接地址。"))? = Some(target.clone());
    window
        .navigate(target)
        .map_err(|_| "无法打开 Black Relay。".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Destination::default())
        .setup(|app| {
            let selected = app.state::<Destination>().0.clone();
            let window =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("Black Relay")
                    .on_navigation(move |url| {
                        if local_console::is_launcher(url) {
                            return true;
                        }
                        match selected.lock() {
                            Ok(target) => target
                                .as_ref()
                                .is_some_and(|t| local_console::same_origin(url, t)),
                            Err(_) => false,
                        }
                    });
            #[cfg(desktop)]
            let window = window
                .inner_size(1280.0, 850.0)
                .min_inner_size(480.0, 520.0)
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny);
            window.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![client_platform, connect_console])
        .run(tauri::generate_context!())
        .expect("Black Relay failed to start");
}
