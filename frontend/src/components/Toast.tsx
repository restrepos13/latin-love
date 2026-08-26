import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useToastStore } from '../stores/toastStore'

export function ToastStack() {
  const toasts = useToastStore((state) => state.toasts)
  const dismiss = useToastStore((state) => state.dismiss)
  const navigate = useNavigate()

  return (
    <div className="pointer-events-none fixed top-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, x: 60, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 60, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="pointer-events-auto cursor-pointer rounded-xl bg-white p-4 shadow-xl ring-1 ring-black/5"
            onClick={() => {
              dismiss(toast.id)
              if (toast.linkPath) navigate(toast.linkPath)
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-gray-900">{toast.title}</p>
                {toast.body && <p className="mt-0.5 line-clamp-2 text-sm text-gray-500">{toast.body}</p>}
              </div>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  dismiss(toast.id)
                }}
                className="shrink-0 text-gray-300 hover:text-gray-500"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
