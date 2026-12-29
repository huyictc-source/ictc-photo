use base64::{Engine as _, engine::general_purpose::STANDARD as BASE64};
use serde::Serialize;
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::{Emitter, Manager};

fn instance_port_file() -> Option<PathBuf> {
    let base = dirs::data_local_dir()?;
    let dir = base.join("com.ictc.photo");
    let _ = fs::create_dir_all(&dir);
    Some(dir.join("instance.port"))
}

/// If another ICTC Photo instance is already running, forward the optional file path
/// to it and return true so the second instance can exit cleanly.
pub fn try_forward_to_existing_instance(file_path: Option<&str>) -> bool {
    let Some(port_file) = instance_port_file() else {
        return false;
    };
    let Ok(port_str) = fs::read_to_string(&port_file) else {
        return false;
    };
    let Ok(port) = port_str.trim().parse::<u16>() else {
        return false;
    };
    let addr = format!("127.0.0.1:{port}");
    let Ok(mut stream) = TcpStream::connect_timeout(
        &addr.parse().unwrap(),
        Duration::from_millis(350),
    ) else {
        return false;
    };
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_read_timeout(Some(Duration::from_millis(400)));
    let payload = match file_path {
        Some(p) if !p.is_empty() => format!("OPEN:{p}\n"),
        _ => "FOCUS:\n".to_string(),
    };
    if stream.write_all(payload.as_bytes()).is_err() {
        return false;
    }
    let mut ack = String::new();
    let mut reader = BufReader::new(stream);
    reader.read_line(&mut ack).is_ok() && ack.trim() == "ICTC_PHOTO_ACK"
}

/// Start a lightweight localhost IPC listener for single-instance handoff.
pub fn start_single_instance_listener(app_handle: tauri::AppHandle) {
    let Some(port_file) = instance_port_file() else {
        return;
    };
    let Ok(listener) = TcpListener::bind("127.0.0.1:0") else {
        return;
    };
    let Ok(local_addr) = listener.local_addr() else {
        return;
    };
    let _ = fs::write(&port_file, local_addr.port().to_string());

    std::thread::spawn(move || {
        for incoming in listener.incoming().flatten() {
            let mut reader = BufReader::new(incoming);
            let mut line = String::new();
            if reader.read_line(&mut line).is_ok() {
                let msg = line.trim();
                if msg.starts_with("OPEN:") || msg == "FOCUS:" {
                    let _ = reader.get_mut().write_all(b"ICTC_PHOTO_ACK\n");
                    if let Some(window) = app_handle.get_webview_window("main") {
                        let _ = window.unminimize();
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                    if let Some(path) = msg.strip_prefix("OPEN:") {
                        let trimmed = path.trim();
                        if !trimmed.is_empty() {
                            let _ = app_handle.emit("open-external-file", trimmed.to_string());
                        }
                    }
                }
            }
        }
    });
}

pub fn cleanup_instance_port_file() {
    if let Some(port_file) = instance_port_file() {
        let _ = fs::remove_file(port_file);
    }
}

#[derive(Serialize)]
pub struct QuickImageMeta {
    pub file_name: String,
    pub file_path: String,
    pub file_size: u64,
    pub width: Option<usize>,
    pub height: Option<usize>,
    pub modified_at: Option<String>,
    pub camera_model: Option<String>,
    pub lens_model: Option<String>,
    pub date_taken: Option<String>,
    pub iso: Option<String>,
    pub exposure_time: Option<String>,
    pub f_number: Option<String>,
    pub focal_length: Option<String>,
}

#[tauri::command]
pub fn get_quick_image_meta(file_path: String) -> Result<QuickImageMeta, String> {
    let path = Path::new(&file_path);
    if !path.is_file() {
        return Err("File does not exist".to_string());
    }

    let metadata = fs::metadata(path).map_err(|e| format!("Failed to read metadata: {e}"))?;
    let file_size = metadata.len();
    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| file_path.clone());

    let modified_at = metadata.modified().ok().map(|st| {
        let dt: chrono::DateTime<chrono::Local> = st.into();
        dt.format("%d/%m/%Y %H:%M").to_string()
    });

    let (width, height) = match imagesize::size(path) {
        Ok(dim) => (Some(dim.width), Some(dim.height)),
        Err(_) => (None, None),
    };

    let mut camera_model = None;
    let mut lens_model = None;
    let mut date_taken = None;
    let mut iso = None;
    let mut exposure_time = None;
    let mut f_number = None;
    let mut focal_length = None;

    if let Ok(file) = fs::File::open(path) {
        let mut bufreader = BufReader::new(&file);
        if let Ok(exif) = exif::Reader::new().read_from_container(&mut bufreader) {
            let get_str = |tag: exif::Tag| -> Option<String> {
                exif.get_field(tag, exif::In::PRIMARY)
                    .map(|f| f.display_value().with_unit(&exif).to_string().trim().trim_matches('"').to_string())
                    .filter(|s| !s.is_empty())
            };
            camera_model = get_str(exif::Tag::Model);
            lens_model = get_str(exif::Tag::LensModel);
            date_taken = get_str(exif::Tag::DateTimeOriginal);
            iso = get_str(exif::Tag::PhotographicSensitivity);
            exposure_time = get_str(exif::Tag::ExposureTime);
            f_number = get_str(exif::Tag::FNumber);
            focal_length = get_str(exif::Tag::FocalLength);
        }
    }

    Ok(QuickImageMeta {
        file_name,
        file_path,
        file_size,
        width,
        height,
        modified_at,
        camera_model,
        lens_model,
        date_taken,
        iso,
        exposure_time,
        f_number,
        focal_length,
    })
}

#[tauri::command]
pub fn trash_quick_file(file_path: String) -> Result<(), String> {
    let path = Path::new(&file_path);
    if !path.exists() {
        return Err("File not found".to_string());
    }
    trash::delete(path).map_err(|e| format!("Failed to move file to Recycle Bin: {e}"))
}

#[tauri::command]
pub fn copy_png_base64_to_clipboard(data_base64: String) -> Result<(), String> {
    let clean = data_base64
        .split_once(',')
        .map(|(_, b)| b)
        .unwrap_or(&data_base64);
    let bytes = BASE64
        .decode(clean.trim())
        .map_err(|e| format!("Invalid base64 image data: {e}"))?;
    let dyn_img = image::load_from_memory(&bytes)
        .map_err(|e| format!("Failed to decode image for clipboard: {e}"))?;
    let rgba = dyn_img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut clipboard = arboard::Clipboard::new()
        .map_err(|e| format!("Failed to access system clipboard: {e}"))?;
    clipboard
        .set_image(arboard::ImageData {
            width: w as usize,
            height: h as usize,
            bytes: std::borrow::Cow::Owned(rgba.into_raw()),
        })
        .map_err(|e| format!("Failed to copy image to clipboard: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn save_base64_file(dest_path: String, data_base64: String) -> Result<String, String> {
    let clean = data_base64
        .split_once(',')
        .map(|(_, b)| b)
        .unwrap_or(&data_base64);
    let bytes = BASE64
        .decode(clean.trim())
        .map_err(|e| format!("Invalid base64 data: {e}"))?;
    let path = Path::new(&dest_path);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create folder: {e}"))?;
    }
    fs::write(path, bytes).map_err(|e| format!("Failed to write file: {e}"))?;
    Ok(dest_path)
}

#[tauri::command]
pub fn save_text_file(dest_path: String, content: String) -> Result<String, String> {
    let path = Path::new(&dest_path);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create folder: {e}"))?;
    }
    fs::write(path, content.as_bytes()).map_err(|e| format!("Failed to write file: {e}"))?;
    Ok(dest_path)
}

/// Offline OCR using Windows 10/11 built-in WinRT OCR Engine (supports Vietnamese & English).
#[tauri::command]
pub async fn ocr_image_text(file_path: String) -> Result<String, String> {
    if !Path::new(&file_path).is_file() {
        return Err("Image file not found".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;

        let path_clone = file_path.clone();
        let output = tokio::task::spawn_blocking(move || {
            let ps_script = r#"
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ImgPath = $env:ICTC_OCR_IMAGE_PATH
if (-not $ImgPath -or -not (Test-Path -LiteralPath $ImgPath)) {
  throw 'Image file path is missing or does not exist'
}
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}
[Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Globalization, ContentType=WindowsRuntime] | Out-Null

$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImgPath)) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

$engine = $null
try {
  $viLang = [Windows.Globalization.Language]::new('vi')
  if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($viLang)) {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($viLang)
  }
} catch {}
if (-not $engine) {
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
}
if (-not $engine) {
  throw 'Windows OCR language pack not available'
}
$result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$lines = $result.Lines | ForEach-Object { $_.Text }
[Console]::Out.Write(($lines -join "`n"))
"#;
            std::process::Command::new("powershell.exe")
                .creation_flags(CREATE_NO_WINDOW)
                .env("ICTC_OCR_IMAGE_PATH", &path_clone)
                .args([
                    "-NoProfile",
                    "-NonInteractive",
                    "-ExecutionPolicy",
                    "Bypass",
                    "-Command",
                    ps_script,
                ])
                .output()
        })
        .await
        .map_err(|e| format!("OCR task failed: {e}"))?
        .map_err(|e| format!("Failed to start Windows OCR: {e}"))?;

        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(if err.is_empty() {
                "Không thể chạy Windows OCR trên ảnh này".to_string()
            } else {
                err
            });
        }

        let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok(text)
    }

    #[cfg(not(target_os = "windows"))]
    {
        Err("Tính năng OCR cục bộ hiện hỗ trợ trên Windows 10/11".to_string())
    }
}
