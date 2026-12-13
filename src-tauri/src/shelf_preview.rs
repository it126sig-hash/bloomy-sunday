//! Tauri adapter for the native shelf preview service.

use base64::Engine;
pub use ethra_core::shelf::ShelfPreview;

pub fn preview(path: &str) -> ShelfPreview {
    let data = ethra_win32::shelf_preview::preview(path);
    ShelfPreview {
        thumb: data.image.and_then(rgba_png_data_uri),
        text: data.text,
        folder: data.folder,
    }
}

fn rgba_png_data_uri(data: ethra_core::types::RgbaImageData) -> Option<String> {
    let image = image::RgbaImage::from_raw(data.width, data.height, data.rgba)?;
    let mut png = Vec::new();
    image::DynamicImage::ImageRgba8(image)
        .write_to(&mut std::io::Cursor::new(&mut png), image::ImageFormat::Png)
        .ok()?;
    Some(format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(png)
    ))
}
