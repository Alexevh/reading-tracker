import '@fontsource-variable/cinzel/wght.css'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/lora/wght.css'
import '@fontsource-variable/lora/wght-italic.css'
import './index.css'
import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { App } from './App'
import { CrashScreen } from './components/CrashScreen'
import { Startup } from './components/Startup'
import { FeedbackProvider } from './components/ui'
import { HubSync } from './hub/HubSync'
import { LibraryProvider } from './state/library'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <MotionConfig reducedMotion="user">
        <HashRouter>
          <FeedbackProvider>
            <LibraryProvider fallback={<p className="grid min-h-dvh place-items-center font-display text-dust">Encendiendo las velas…</p>}>
              <Startup />
              <HubSync />
              <App />
            </LibraryProvider>
          </FeedbackProvider>
        </HashRouter>
      </MotionConfig>
    </CrashScreen>
  </StrictMode>,
)
