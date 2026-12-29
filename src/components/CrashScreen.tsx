import { Component, type ReactNode } from 'react'
import { downloadBackup } from '../db/backup'
import { Button } from './ui'

/** Si la interfaz falla, los datos siguen en el navegador: ofrece descargarlos. */
export class CrashScreen extends Component<{ children: ReactNode }, { failed: boolean; note: string }> {
  override state = { failed: false, note: '' }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-semibold">Algo falló en la pantalla</h1>
        <p className="font-body text-dust">Tus lecturas siguen guardadas en este navegador. Recargá la página; si vuelve a pasar, descargá un backup.</p>
        <div className="flex justify-center gap-2">
          <Button variant="primary" onClick={() => location.reload()}>Recargar</Button>
          <Button onClick={() => void downloadBackup().then(() => this.setState({ note: 'Backup descargado.' }), () => this.setState({ note: 'No se pudo leer la base de datos. Cerrá otras pestañas de la app y recargá.' }))}>Descargar backup</Button>
        </div>
        <p role="status" className="text-sm text-dust">{this.state.note}</p>
      </main>
    )
  }
}
