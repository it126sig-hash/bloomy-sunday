#[derive(Debug, Clone, PartialEq)]
pub struct AudioSessionInfo {
    pub pid: u32,
    pub name: String,
    pub process_path: Option<String>,
    pub volume: f32,
    pub is_muted: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum OverlayHudEvent {
    VolumeChanged { volume: f32, is_muted: bool },
    BrightnessChanged { brightness: u32 },
}
