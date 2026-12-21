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

pub(crate) fn same_origin(url: &Url, target: &Url) -> bool {
    url.scheme() == target.scheme()
        && url.host_str() == target.host_str()
        && url.port_or_known_default() == target.port_or_known_default()
        && url.username().is_empty()
        && url.password().is_none()
}

pub(crate) fn tailnet_url(input: &str) -> Option<Url> {
    let mut url = Url::parse(input.trim()).ok()?;
    let host = url.host_str()?;
    if url.scheme() != "https"
        || host.split('.').count() < 4
        || !host.ends_with(".ts.net")
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return None;
    }
    url.set_path("/autonomous");
    url.set_query(None);
    url.set_fragment(None);
    Some(url)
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
        assert!(same_origin(&console_url(), &console_url()));
        assert!(is_launcher(
            &Url::parse("tauri://localhost/index.html").unwrap()
        ));
        assert_eq!(
            tailnet_url("https://mac.example.ts.net:8443/")
                .unwrap()
                .path(),
            "/autonomous"
        );
        assert!(tailnet_url("https://mac.example.ts.net.attacker.test/").is_none());
        assert!(tailnet_url("https://user@mac.example.ts.net/").is_none());
        for target in [
            "https://127.0.0.1:18542/autonomous",
            "http://127.0.0.1:38473",
            "http://127.0.0.1:18542.evil.test",
            "http://person@127.0.0.1:18542",
            "https://example.com",
            "file:///tmp/test",
        ] {
            if let Ok(url) = Url::parse(target) {
                assert!(!same_origin(&url, &console_url()));
            }
        }
    }
}
