slint::slint! {
    #[edition = "1.19"]
    export component EthraHostWindow inherits Window {
        title: "ETHRA Slint Host";
        preferred-width: 480px;
        preferred-height: 240px;

        Text {
            text: "Slint host scaffold";
            horizontal-alignment: center;
            vertical-alignment: center;
        }
    }
}

fn main() -> Result<(), slint::PlatformError> {
    let window = EthraHostWindow::new()?;
    window.run()
}
