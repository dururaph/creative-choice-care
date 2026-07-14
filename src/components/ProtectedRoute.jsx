// Gate for any route that requires login, optionally restricted to a
// specific role ('admin' or 'caregiver'). Redirects to /login if there's no
// session, or to the user's own home if they're logged in but wrong role.
import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

export default function ProtectedRoute({ children, requireRole }) {
  const { session, role, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">
        Loading…
      </div>
    )
  }

  if (!session) return <Navigate to="/login" replace />

  if (requireRole && role !== requireRole) {
    const home = role === 'admin' ? '/admin' : '/today'
    return <Navigate to={home} replace />
  }

  return children
}
