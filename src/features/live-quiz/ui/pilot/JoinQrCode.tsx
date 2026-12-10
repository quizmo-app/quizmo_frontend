import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Button } from '@/shared/ui/Button'

/**
 * QM-15 : salle d'attente, QR code et lien pour rejoindre le quiz depuis un smartphone.
 * Le lien est copiable ; si le QR code ne peut pas être généré, le lien reste affiché.
 */
export function JoinQrCode({ url, code }: { url: string; code: string }) {
  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(url, { width: 192, margin: 1 }).then(
      (dataUrl) => {
        if (!cancelled) setQrUrl(dataUrl)
      },
      () => {
        if (!cancelled) setQrUrl(null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [url])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      // Presse-papiers indisponible : le lien reste visible et sélectionnable.
    }
  }

  return (
    <div className="mt-(--space-5) flex flex-wrap items-center justify-center gap-(--space-5) rounded-lg bg-stage-card p-(--space-5) text-stage-card-ink">
      {qrUrl && (
        <img src={qrUrl} alt={`QR code pour rejoindre le quiz avec le code ${code}`} className="size-44 rounded-sm" />
      )}
      <div className="flex flex-col items-center gap-(--space-2) sm:items-start">
        <p className="max-w-xs break-all typo-body-small select-text">{url}</p>
        <Button type="button" variant="secondary" size="sm" onClick={copyLink}>
          {copied ? 'Lien copié' : 'Copier le lien'}
        </Button>
      </div>
    </div>
  )
}
