import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import AdminLayout from './pages/admin/AdminLayout'
import AdminClients from './pages/admin/AdminClients'
import AdminStaff from './pages/admin/AdminStaff'
import AdminSchedule from './pages/admin/AdminSchedule'
import CaregiverHome from './pages/caregiver/CaregiverHome'
import CaregiverVisit from './pages/caregiver/CaregiverVisit'

function RoleHome() {
  const { role, loading } = useAuth()
  if (loading) return null
  return <Navigate to={role === 'admin' ? '/admin' : '/today'} replace />
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<RoleHome />} />

        <Route
          path="/admin"
          element={
            <ProtectedRoute requireRole="admin">
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="clients" replace />} />
          <Route path="clients" element={<AdminClients />} />
          <Route path="staff" element={<AdminStaff />} />
          <Route path="schedule" element={<AdminSchedule />} />
        </Route>

        <Route
          path="/today"
          element={
            <ProtectedRoute requireRole="caregiver">
              <CaregiverHome />
            </ProtectedRoute>
          }
        />
        <Route
          path="/today/:shiftId"
          element={
            <ProtectedRoute requireRole="caregiver">
              <CaregiverVisit />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  )
}
