import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats as F } from 'html5-qrcode'

const FORMATS = [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.CODE_93, F.ITF, F.CODABAR, F.QR_CODE]

export default function Scanner({ onCode }) {
  const cb = useRef(onCode)
  cb.current = onCode
  const [err, setErr] = useState('')

  useEffect(() => {
    const scanner = new Html5Qrcode('reader', { formatsToSupport: FORMATS, verbose: false })
    let started = false
    let cancelled = false
    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 280, height: 150 } },
        (text, res) => cb.current(text, res?.result?.format?.formatName || ''),
        () => {}
      )
      .then(() => {
        started = true
        if (cancelled) scanner.stop().then(() => scanner.clear()).catch(() => {})
      })
      .catch((e) => setErr(String(e?.message || e)))
    return () => {
      cancelled = true
      if (started) scanner.stop().then(() => scanner.clear()).catch(() => {})
    }
  }, [])

  return (
    <div className="scanner">
      <div id="reader" />
      {err && <p className="error">Camera error: {err}<br />Allow camera permission (HTTPS required).</p>}
    </div>
  )
}
