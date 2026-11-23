import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';

/** Lee un código de barras con la cámara. Requiere HTTPS (o localhost). */
export default function Escaner({ onDetectado, onCerrar }) {
  const video = useRef(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let controles;
    let cancelado = false;

    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const lector = new BrowserMultiFormatReader();
        controles = await lector.decodeFromConstraints(
          { video: { facingMode: 'environment' } },
          video.current,
          (resultado) => {
            if (resultado && !cancelado) {
              cancelado = true;
              controles?.stop();
              navigator.vibrate?.(60);
              onDetectado(resultado.getText());
            }
          },
        );
        if (cancelado) controles.stop();
      } catch (e) {
        setError(
          e?.name === 'NotAllowedError'
            ? 'Permite el uso de la cámara para escanear.'
            : 'No se pudo abrir la cámara. Puedes escribir el código a mano.',
        );
      }
    })();

    return () => {
      cancelado = true;
      controles?.stop();
    };
  }, [onDetectado]);

  const [manual, setManual] = useState('');

  return (
    <Modal titulo="Escanear código" onCerrar={onCerrar}>
      <div className="form">
        {error ? (
          <div className="mensaje info">{error}</div>
        ) : (
          <video ref={video} className="escaner-video" muted playsInline />
        )}
        <form
          className="barra-busqueda"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) onDetectado(manual.trim());
          }}
        >
          <input
            className="input"
            inputMode="numeric"
            placeholder="O escribe el código"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            aria-label="Código de barras"
          />
          <button className="btn" type="submit">
            Buscar
          </button>
        </form>
      </div>
    </Modal>
  );
}
