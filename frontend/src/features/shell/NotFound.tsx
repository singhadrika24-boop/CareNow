import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="center-page">
      <div className="panel" style={{ padding: 32, maxWidth: 420, textAlign: 'center' }}>
        <h1 style={{ fontSize: 'var(--fs-xl)' }}>Page not found</h1>
        <p className="muted" style={{ margin: '8px 0 20px' }}>That address does not exist in this prototype.</p>
        <Link className="btn btn-primary" to="/">Go to the CareNow home page</Link>
      </div>
    </div>
  );
}
