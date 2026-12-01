import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createDirectorMiddleware } from './server/director.mjs'

function directorServer(): Plugin {
  let devMiddleware: ReturnType<typeof createDirectorMiddleware> | undefined
  let previewMiddleware: ReturnType<typeof createDirectorMiddleware> | undefined

  return {
    name: 'shadowplay:director-server',
    apply: 'serve',
    configureServer(server) {
      devMiddleware = createDirectorMiddleware()
      server.middlewares.use(devMiddleware)
    },
    closeServer() {
      devMiddleware?.dispose()
      devMiddleware = undefined
    },
    configurePreviewServer(server) {
      previewMiddleware = createDirectorMiddleware()
      server.middlewares.use(previewMiddleware)
    },
    closePreviewServer() {
      previewMiddleware?.dispose()
      previewMiddleware = undefined
    },
  }
}

export default defineConfig({
  plugins: [react(), directorServer()],
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
})
