import { Link, NavLink, Outlet, Navigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, ShoppingBag, Receipt, UtensilsCrossed, CalendarCheck, BookOpen,
  Percent, Clock, PackageOpen, TrendingUp, Settings, LogOut, Home, Users, type LucideIcon,
} from 'lucide-react';
import { useStore, hasPerm, ROLE_LABEL, type Perm } from '@/lib/store';

interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean; perm: Perm }

const ALL_NAV: NavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true, perm: 'dashboard' },
  { to: '/admin/pesanan', label: 'Pesanan', icon: ShoppingBag, perm: 'pesanan' },
  { to: '/admin/kasir', label: 'Kasir', icon: Receipt, perm: 'kasir' },
  { to: '/admin/dapur', label: 'Dapur', icon: UtensilsCrossed, perm: 'dapur' },
  { to: '/admin/reservasi', label: 'Reservasi', icon: CalendarCheck, perm: 'reservasi' },
  { to: '/admin/menu', label: 'Kelola Menu', icon: BookOpen, perm: 'menu' },
  { to: '/admin/promo', label: 'Promo', icon: Percent, perm: 'promo' },
  { to: '/admin/rekomendasi', label: 'Rekomendasi', icon: Clock, perm: 'rekomendasi' },
  { to: '/admin/stok', label: 'Stok', icon: PackageOpen, perm: 'stok' },
  { to: '/admin/laporan', label: 'Laporan', icon: TrendingUp, perm: 'laporan' },
  { to: '/admin/pengaturan', label: 'Pengaturan', icon: Settings, perm: 'pengaturan' },
  { to: '/admin/pengguna', label: 'Pengguna', icon: Users, perm: 'pengguna' },
];

export default function AdminLayout() {
  const { session, sessionReady, logout, settings } = useStore();
  const location = useLocation();

  if (!sessionReady) return <p className="p-8 text-sm text-[#4B6B5B]">Memuat…</p>;
  if (!session) return <Navigate to="/admin/login" replace />;
  const nav = ALL_NAV.filter((n) => hasPerm(session.role, n.perm));
  // Peran tanpa akses dashboard langsung diarahkan ke menu pertama yang diizinkan
  if (location.pathname === '/admin' && !hasPerm(session.role, 'dashboard') && nav[0]) return <Navigate to={nav[0].to} replace />;
  const allowed = nav.some((n) => location.pathname === n.to || (n.end !== true && location.pathname.startsWith(n.to + '/')));

  return (
    <div className="min-h-screen bg-[#F4F7F4] flex" data-testid="admin-layout">
      {/* Sidebar */}
      <aside className="w-60 bg-[#0F3524] text-white flex-col hidden lg:flex fixed inset-y-0">
        <div className="p-5 flex items-center gap-2.5 border-b border-white/10">
          <img src="/foto/logo/logo.jpeg" alt="Logo" className="w-9 h-9 rounded-full object-cover" />
          <div>
            <p className="font-heading font-bold text-sm leading-tight">Waroeng SR</p>
            <p className="text-[10px] text-[#9BB8A9]">Panel Internal</p>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" data-testid="admin-sidebar">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              data-testid={`admin-nav-${n.to.split('/').pop() ?? 'dashboard'}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
                  isActive ? 'bg-[#D32F2F] text-white shadow-md' : 'text-[#9BB8A9] hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <n.icon className="w-4 h-4" /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-white/10 space-y-1">
          <Link to="/" className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#9BB8A9] hover:bg-white/10 hover:text-white">
            <Home className="w-4 h-4" /> Lihat Website
          </Link>
          <button
            onClick={() => { void logout(); }}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#9BB8A9] hover:bg-white/10 hover:text-white"
            data-testid="btn-logout"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>
      </aside>

      {/* Konten */}
      <div className="flex-1 lg:ml-60 flex flex-col min-h-screen min-w-0">
        <header className="bg-white border-b border-[#E0EBE4] px-6 py-3 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2 lg:hidden overflow-x-auto min-w-0">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} data-testid={`admin-mnav-${n.to.split('/').pop() ?? 'dashboard'}`} className={({ isActive }) => `pill shrink-0 ${isActive ? 'pill-on' : 'pill-off'} !px-3 !py-1.5`}>
                {n.label}
              </NavLink>
            ))}
          </div>
          <p className="hidden lg:block text-sm text-[#4B6B5B]">{settings.openHour}–{settings.closeHour} WIB · Buka setiap hari</p>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs text-[#4B6B5B] hidden sm:inline" data-testid="admin-user">Masuk sebagai <b className="text-[#14452F]">{session.name}</b> ({ROLE_LABEL[session.role]})</span>
            <button onClick={() => { void logout(); }} className="btn-ghost btn-sm lg:hidden">Keluar</button>
          </div>
        </header>
        <main className="flex-1 p-6 lg:p-8">
          {allowed ? <Outlet /> : (
            <div className="card-b text-center py-12 space-y-2" data-testid="admin-access-denied">
              <p className="h-serif text-2xl">Akses ditolak</p>
              <p className="text-sm text-[#4B6B5B]">Peran <b>{session.role}</b> tidak memiliki izin untuk halaman ini.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
