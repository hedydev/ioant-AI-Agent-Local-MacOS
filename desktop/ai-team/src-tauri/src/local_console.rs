use std::{
    io::{Read, Write},
    net::{Ipv4Addr, SocketAddr, TcpStream},
    time::Duration,
};
use tauri::Url;

const PORT: u16 = 18542;
const PAGE_MARKER: &str = "<title>AI 开发团队 · OpenClaw</title>";

pub(crate) fn console_url() -> Url {
    Url::parse(&format!("http://127.0.0.1:{PORT}/autonomous")).expect("fixed loopback URL")
}

pub(crate) fn is_launcher(url: &Url) -> bool {
    url.scheme() == "tauri"
        && url.host_str() == Some("localhost")
        && url.username().is_empty()
        && url.password().is_none()
}

pub(crate) fn allows_navigation(url: &Url) -> bool {
    is_launcher(url)
        || (url.scheme() == "http"
            && url.host_str() == Some("127.0.0.1")
            && url.port() == Some(PORT)
            && url.username().is_empty()
            && url.password().is_none())
}

pub(crate) fn probe() -> Result<(), String> {
    let result = (|| -> std::io::Result<bool> {
        let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, PORT));
        let timeout = Duration::from_millis(850);
        let mut stream = TcpStream::connect_timeout(&addr, timeout)?;
        stream.set_read_timeout(Some(timeout))?;
        stream.set_write_timeout(Some(timeout))?;
        write!(
            stream,
            "GET /autonomous HTTP/1.0\r\nHost: 127.0.0.1:{PORT}\r\nConnection: close\r\n\r\n"
        )?;
        let mut response = Vec::with_capacity(8192);
        let mut bytes = [0; 4096];
        for _ in 0..4 {
            let count = stream.read(&mut bytes)?;
            if count == 0 {
                break;
            }
            response.extend_from_slice(&bytes[..count]);
            if response
                .windows(PAGE_MARKER.len())
                .any(|part| part == PAGE_MARKER.as_bytes())
            {
                return Ok(response.starts_with(b"HTTP/1.1 200 ")
                    || response.starts_with(b"HTTP/1.0 200 "));
            }
        }
        Ok(false)
    })();
    if matches!(result, Ok(true)) {
        Ok(())
    } else {
        Err("未找到本机 AI Team 服务（18542）。请先启动服务，再重试。".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restricts_navigation_to_the_embedded_launcher_and_team_port() {
        assert!(allows_navigation(&console_url()));
        assert!(allows_navigation(
            &Url::parse("tauri://localhost/index.html").unwrap()
        ));
        for target in [
            "https://127.0.0.1:18542/autonomous",
            "http://127.0.0.1:38473",
            "http://127.0.0.1:18542.evil.test",
            "http://person@127.0.0.1:18542",
            "https://example.com",
            "file:///tmp/test",
        ] {
            assert!(!allows_navigation(&Url::parse(target).unwrap()));
        }
    }
}
