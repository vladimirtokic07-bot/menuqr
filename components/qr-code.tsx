"use client"

import { useEffect, useRef, useState } from "react"
import { Download } from "lucide-react"
import { QRCodeCanvas } from "qrcode.react"

import { Button } from "@/components/ui/button"
import { buildMenuUrl } from "@/lib/qr"

type QrCodePreviewProps = {
  slug: string
}

/**
 * Renders the guest-menu QR code for the current public origin and offers a
 * PNG download. The origin is read from window.location.origin inside an
 * effect so this never crashes during server rendering (window is undefined on
 * the server) and never encodes a hardcoded localhost URL.
 */
export function QrCodePreview({ slug }: QrCodePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    setUrl(buildMenuUrl(window.location.origin, slug))
  }, [slug])

  function handleDownload() {
    const canvas = canvasRef.current
    if (!canvas || !url) return

    const dataUrl = canvas.toDataURL("image/png")
    const link = document.createElement("a")
    link.href = dataUrl
    link.download = `${slug}-qr.png`
    link.click()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid aspect-square place-items-center rounded-2xl bg-white p-4">
        {url ? (
          // QRCodeCanvas writes its own inline width/height (size px) on the
          // canvas, which outranks className, so the size must be overridden
          // through the `style` prop (merged after the library's own values).
          // Only the CSS box shrinks to fit the card; the canvas pixel buffer
          // stays 512px so the downloaded PNG is unchanged.
          <QRCodeCanvas
            ref={canvasRef}
            value={url}
            size={512}
            level="M"
            bgColor="#FFFFFF"
            fgColor="#000000"
            marginSize={2}
            style={{ width: "100%", height: "auto" }}
            className="block"
            title={`QR code for ${url}`}
          />
        ) : (
          <div className="size-10 animate-pulse rounded-lg bg-stone-200" />
        )}
      </div>
      <Button
        type="button"
        onClick={handleDownload}
        disabled={!url}
        className="w-full bg-white text-emerald-950 hover:bg-stone-100"
      >
        <Download className="size-4" /> Download QR code
      </Button>
    </div>
  )
}
