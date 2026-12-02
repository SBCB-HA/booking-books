import './LoginPage.css'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../../api/client'
import { loginDestination } from '../../api/auth'
import AppLayout from '../../layouts/AppLayout/AppLayout'
import { Icon } from '../../components/Sidebar/Sidebar'

export default function LoginPage({
  initialMode = 'login',
}: {
  initialMode?: 'login' | 'register'
}) {
  const navigate = useNavigate()

  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isRegistering, setIsRegistering] = useState(false)

  const [error, setError] = useState('')
  const [registerError, setRegisterError] = useState('')
  const [message, setMessage] = useState('')

  async function handleLogin(
    event: React.SubmitEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (isSubmitting) return

    setError('')
    setMessage('')
    setIsSubmitting(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/login`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            email,
            password,
          }),
        },
      )

      const data = await response.json()

      if (!response.ok) {
        const errorMessage = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message

        setError(errorMessage || 'Đăng nhập thất bại')
        return
      }

      setPassword('')
      navigate(loginDestination(data.user?.role), { replace: true })
    } catch {
      setError('Không thể kết nối đến máy chủ. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleRegister(
    event: React.SubmitEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (isRegistering) return

    setRegisterError('')
    setMessage('')
    setIsRegistering(true)

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/register`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
          }),
        },
      )

      const data = await response.json()

      if (!response.ok) {
        const errorMessage = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message

        setRegisterError(errorMessage || 'Đăng ký thất bại')
        return
      }

      setName('')
      setPassword('')
      setError('')
      setMessage('Đăng ký thành công. Vui lòng đăng nhập.')
      setMode('login')
    } catch {
      setRegisterError(
        'Không thể kết nối đến máy chủ. Vui lòng thử lại.',
      )
    } finally {
      setIsRegistering(false)
    }
  }

  async function handleCheckAccount() {
    setError('')
    setMessage('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/me`,
        {
          credentials: 'include',
        },
      )

      const data = await response.json()

      if (!response.ok) {
        const errorMessage = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message

        setError(errorMessage || 'Không thể lấy thông tin tài khoản')
        return
      }

      setMessage(`JWT hợp lệ. Tài khoản hiện tại: ${data.name}`)
    } catch {
      setError('Không thể kết nối đến máy chủ')
    }
  }

  return (
    <AppLayout variant="auth">
      <main className="auth-page">
        <p className="auth-eyebrow">
          <Icon name="sparkle" size={15} />
          CHÀO MỪNG ĐẾN ROOMLY
        </p>

        {mode === 'login' ? (
          <>
            <h1>Chào mừng trở lại</h1>

            <p className="auth-description">
              Đăng nhập để tìm không gian phù hợp và quản lý lịch đặt
              của bạn.
            </p>

            <form className="auth-form" onSubmit={handleLogin}>
              <div className="auth-field">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="ban@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="password">Mật khẩu</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu của bạn"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              {error && (
                <p
                  className="auth-feedback auth-feedback-error"
                  role="alert"
                >
                  {error}
                </p>
              )}

              {message && (
                <p
                  className="auth-feedback auth-feedback-success"
                  role="status"
                >
                  {message}
                </p>
              )}

              <button
                className="auth-submit"
                type="submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
              </button>
            </form>

            <p className="auth-forgot"><Link to="/forgot-password">Quên mật khẩu?</Link></p>
            <p className="auth-register">
              Chưa có tài khoản?{' '}
              <button
                type="button"
                className="auth-switch"
                disabled={isSubmitting}
                onClick={() => {
                  setError('')
                  setMessage('')
                  setRegisterError('')
                  setPassword('')
                  setMode('register')
                }}
              >
                Đăng ký ngay
              </button>
            </p>
          </>
        ) : (
          <>
            <h1>Tạo tài khoản</h1>

            <p className="auth-description">
              Bắt đầu tìm không gian phù hợp cho cuộc gặp tiếp theo
              của bạn.
            </p>

            <form className="auth-form" onSubmit={handleRegister}>
              <div className="auth-field">
                <label htmlFor="register-name">Họ và tên</label>
                <input
                  id="register-name"
                  name="name"
                  autoComplete="name"
                  placeholder="Nguyễn Văn An"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={isRegistering}
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="register-email">Email</label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="ban@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={isRegistering}
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="register-password">Mật khẩu</label>
                <input
                  id="register-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Tạo mật khẩu của bạn"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isRegistering}
                  required
                />
              </div>

              {registerError && (
                <p
                  className="auth-feedback auth-feedback-error"
                  role="alert"
                >
                  {registerError}
                </p>
              )}

              <button
                className="auth-submit"
                type="submit"
                disabled={isRegistering}
              >
                {isRegistering
                  ? 'Đang tạo tài khoản…'
                  : 'Tạo tài khoản'}
              </button>
            </form>

            <p className="auth-register">
              Đã có tài khoản?{' '}
              <button
                type="button"
                className="auth-switch"
                disabled={isRegistering}
                onClick={() => {
                  setRegisterError('')
                  setError('')
                  setMessage('')
                  setPassword('')
                  setMode('login')
                }}
              >
                Đăng nhập
              </button>
            </p>
          </>
        )}

        <p className="auth-security">
          <Icon name="shield" size={14} />
          Không gian của bạn, trong tầm tay.
        </p>

        {mode === 'login' && (
          <button
            className="auth-check"
            type="button"
            onClick={handleCheckAccount}
            disabled={isSubmitting}
          >
            Kiểm tra tài khoản
          </button>
        )}
      </main>
    </AppLayout>
  )
}