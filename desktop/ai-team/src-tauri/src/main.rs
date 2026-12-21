mod local_console;
use tauri::{webview::NewWindowResponse, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[tauri::command]
async fn connect_console(window: WebviewWindow) -> Result<(), String> {
    // This command is available only to the embedded launcher, not the remote console.
    let url = window
        .url()
        .map_err(|_| String::from("无法读取当前窗口。"))?;
    if !local_console::is_launcher(&url) {
        return Err("只能从应用连接页发起连接。".into());
    }
    tauri::async_runtime::spawn_blocking(local_console::probe)
        .await
        .map_err(|_| String::from("无法检查本机 AI Team 服务。"))??;
    window
        .navigate(local_console::console_url())
        .map_err(|_| "无法打开 AI Team。".into())
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("OpenClaw AI Team")
                .inner_size(1280.0, 850.0)
                .min_inner_size(480.0, 520.0)
                .on_navigation(local_console::allows_navigation)
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![connect_console])
        .run(tauri::generate_context!())
        .expect("OpenClaw AI Team failed to start");
}
