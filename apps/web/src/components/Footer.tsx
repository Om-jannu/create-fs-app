import Link from 'next/link';
import { Star, Package } from 'lucide-react';

export default function Footer() {
  return (
    <>
      <footer className="foot">
        <div className="brand-block">
          <div className="b">
            <span className="prompt">$</span>create-fs-app
          </div>
          <p>A CLI for production-ready full-stack TypeScript monorepos. ISC licensed.</p>
          <div className="footer-cta">
            <a
              href="https://github.com/Om-jannu/create-fs-app"
              className="nav-gh"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Star size={12} /> github
            </a>
            <a
              href="https://www.npmjs.com/package/create-fs-app"
              className="nav-gh"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Package size={12} /> npm
            </a>
          </div>
        </div>

        <div>
          <h4>Explore</h4>
          <ul>
            <li><Link href="/builder">Builder</Link></li>
            <li><Link href="/templates">Templates</Link></li>
            <li><Link href="/docs">Docs</Link></li>
            <li><Link href="/docs#cmd-list">CLI commands</Link></li>
          </ul>
        </div>

        <div>
          <h4>Contribute</h4>
          <ul>
            <li>
              <a href="https://github.com/Om-jannu/create-fs-app/blob/master/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer">
                Contributing guide
              </a>
            </li>
            <li>
              <a href="https://github.com/Om-jannu/create-fs-app-templates" target="_blank" rel="noopener noreferrer">
                Templates repo
              </a>
            </li>
            <li>
              <a href="https://github.com/Om-jannu/create-fs-app/issues" target="_blank" rel="noopener noreferrer">
                Issues
              </a>
            </li>
          </ul>
        </div>
      </footer>

      <div className="foot-bottom">
        <span>© 2026 create-fs-app · ISC</span>
        <span>$ built for developers who hate boilerplate</span>
      </div>
    </>
  );
}
