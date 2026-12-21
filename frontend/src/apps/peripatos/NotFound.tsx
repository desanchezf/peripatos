import { Link } from 'react-router-dom'
import { Icon } from './ui'

export function NotFound() {
  return (
    <div className="nt-empty">
      <Icon name="alert" size={32} />
      <h1 className="t-title-2">Esta página no existe</h1>
      <p className="nt-muted">Revisa la dirección o vuelve al <Link to="/peripatos">panel</Link>.</p>
    </div>
  )
}
