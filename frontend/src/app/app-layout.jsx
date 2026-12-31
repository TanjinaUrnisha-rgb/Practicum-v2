import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { logout } from "../shared/http/client";
import { Icon } from "../shared/ui/primitives";
import { useApp } from "./workspace-provider";
import { navigation } from "./navigation";
import { WorkspaceRoutes } from "./routes";
const navigationItems = navigation.flatMap((group) => group.items);
const businessDate = new Intl.DateTimeFormat("en-BD", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});
export function AppLayout({ onLogout }) {
  const { user, manager, admin, data, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => setOpen(false), [location.pathname]);
  const currentPage = navigationItems.find(
    (item) => item.path === location.pathname,
  );
  function searchProducts(event) {
    event.preventDefault();
    navigate("/products?q=" + encodeURIComponent(search));
  }
  async function signOut() {
    try {
      await logout();
      onLogout();
      navigate("/login");
    } catch (error) {
      notify(error.message);
    }
  }
  return (
    <div className="app-shell">
      {open && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={"sidebar " + (open ? "is-open" : "")}>
        <Link className="brand" to="/overview">
          <span className="brand-mark">
            <Icon name="box" size={25} />
          </span>
          stockroom<span className="brand-period">.</span>
        </Link>
        <div className="business-switch">
          <span className="business-monogram">{data.settings.name[0]}</span>
          <div>
            <strong>{data.settings.name}</strong>
            <small>Business workspace</small>
          </div>
          <span className="status-dot" />
        </div>
        <nav aria-label="Main navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.title}>
              <span className="nav-label">{group.title}</span>
              {group.items
                .filter(({ access }) => {
                  if (access === "admin") return admin;
                  if (access === "manager") return manager;
                  return true;
                })
                .map(({ path, label, icon }) => (
                  <NavLink
                    to={path}
                    key={path}
                    className={({ isActive }) =>
                      "nav-link " + (isActive ? "active" : "")
                    }
                  >
                    <Icon name={icon} size={19} />
                    <span>{label}</span>
                    {path === "/reorder" && data.stats.lowStock > 0 && (
                      <small className="nav-count">{data.stats.lowStock}</small>
                    )}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">
            {user.name
              .split(" ")
              .map((w) => w[0])
              .slice(0, 2)
              .join("")}
          </div>
          <div>
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <button className="icon-btn" aria-label="Sign out" onClick={signOut}>
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <button
            className="icon-btn mobile-menu"
            aria-label="Open navigation"
            onClick={() => setOpen(true)}
          >
            <Icon name="menu" />
          </button>
          <div className="breadcrumb">
            <span>Workspace</span>
            <Icon name="chevron" size={13} />
            <strong>{currentPage?.label ?? "Overview"}</strong>
          </div>
          <form className="global-search" onSubmit={searchProducts}>
            <Icon name="search" size={17} />
            <input
              aria-label="Search workspace products"
              placeholder="Find something…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <kbd>↵</kbd>
          </form>
          <span className="today-label">{businessDate.format(new Date())}</span>
        </header>
        <main className="content" id="main-content">
          <WorkspaceRoutes />
        </main>
        <footer className="app-footer">
          <span>Stockroom · Thoughtful tools for everyday business.</span>
          <span>
            <i className="status-dot" />
            Your records, in order.
          </span>
        </footer>
      </div>
    </div>
  );
}
