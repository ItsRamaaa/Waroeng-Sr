import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ShoppingBag, Menu as MenuIcon, X, Minus, Plus, Trash2 } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useStore, rp, instagramLabel } from '@/lib/store';
import { waLink as wa, waUmum } from '@/lib/wa';
import { toast } from 'sonner';

const NAV = [
  { to: '/', label: 'Beranda' },
  { to: '/menu', label: 'Menu' },
  { to: '/paket', label: 'Paket Hantaran' },
  { to: '/pesan', label: 'Pesan' },
  { to: '/reservasi', label: 'Reservasi' },
  { to: '/cerita', label: 'Cerita' },
  { to: '/wisata', label: 'Wisata' },
  { to: '/kontak', label: 'Kontak' },
];

function CartDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { cartItems, setCartQty, cartQuote, clearCart } = useStore();
  const { promo, discount, subtotal: cartSubtotal } = cartQuote;
  const navigate = useNavigate();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md bg-white p-0 flex flex-col">
        <SheetHeader className="px-6 pt-6 pb-2 border-b border-[#E0EBE4]">
          <SheetTitle className="font-heading text-[#14452F] text-xl" data-testid="cart-drawer-title">Keranjang Pesanan</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {cartItems.length === 0 && (
            <p className="text-sm text-[#4B6B5B] py-8 text-center">Keranjang masih kosong. <Link to="/menu" className="font-bold text-[#2E7D32]" data-testid="link-cart-to-menu">Lihat Menu →</Link></p>
          )}
          {cartItems.map(({ item, qty }) => (
            <div key={item.id} className="flex gap-3 items-center border border-[#E0EBE4] rounded-2xl p-3" data-testid={`cart-item-${item.id}`}>
              <div className="flex-1">
                <p className="font-bold text-sm text-[#14452F]">{item.name}</p>
                <p className="text-xs text-[#4B6B5B]">{rp(item.price)}</p>
              </div>
              <div className="flex items-center gap-2">
                <button aria-label="Kurangi" data-testid={`btn-cart-minus-${item.id}`} onClick={() => setCartQty(item.id, qty - 1)} className="w-7 h-7 rounded-lg border border-[#E0EBE4] flex items-center justify-center text-[#14452F]"><Minus className="w-3.5 h-3.5" /></button>
                <span className="text-sm font-bold w-5 text-center" data-testid={`cart-qty-${item.id}`}>{qty}</span>
                <button aria-label="Tambah" data-testid={`btn-cart-plus-${item.id}`} onClick={() => setCartQty(item.id, qty + 1)} className="w-7 h-7 rounded-lg border border-[#E0EBE4] flex items-center justify-center text-[#14452F]"><Plus className="w-3.5 h-3.5" /></button>
                <button aria-label="Hapus" onClick={() => setCartQty(item.id, 0)} className="text-[#D32F2F] ml-1"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
        {cartItems.length > 0 && (
          <div className="px-6 py-4 border-t border-[#E0EBE4] space-y-2">
            <div className="flex justify-between text-sm"><span className="text-[#4B6B5B]">Subtotal</span><span className="font-bold text-[#14452F]" data-testid="cart-subtotal">{rp(cartSubtotal)}</span></div>
            {discount > 0 && (
              <div className="flex justify-between text-xs text-[#D32F2F]" data-testid="cart-promo"><span>{promo?.name}</span><span>-{rp(discount)}</span></div>
            )}
            <div className="flex justify-between font-bold text-base border-t border-[#E0EBE4] pt-2"><span className="text-[#14452F]">Total</span><span className="text-[#14452F]" data-testid="cart-total">{rp(cartSubtotal - discount)}</span></div>
            <button data-testid="btn-cart-checkout" className="btn-red w-full" onClick={() => { onOpenChange(false); navigate('/pesan'); }}>Lanjut Pesan</button>
            <button className="btn-ghost w-full btn-sm" onClick={() => { clearCart(); toast.success('Keranjang dikosongkan'); }}>Kosongkan Keranjang</button>
            <p className="text-[11px] text-[#4B6B5B] text-center">Pesan antar hanya lewat GoFood / GrabFood.</p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function CustomerLayout({ children }: { children: ReactNode }) {
  const { cartCount, cartQuote, settings } = useStore();
  const cartSubtotal = cartQuote.subtotal;
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const waLink = wa(settings.wa, waUmum());
  const waDisplay = (() => {
    const digits = settings.wa.replace(/\D/g, '');
    const local = digits.startsWith('62') ? `0${digits.slice(2)}` : digits;
    return local.length > 8 ? `${local.slice(0, 4)}-${local.slice(4, 8)}-${local.slice(8)}` : local;
  })();

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col">
      {/* Info bar */}
      <div className="bg-[#0A2418] text-white text-[11px] py-2 px-4 flex flex-wrap gap-x-5 gap-y-1 justify-center">
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#2E7D32] inline-block" /> Buka Setiap Hari: {settings.openHour} sampai {settings.closeHour} WIB</span>
        <span>100% Halal</span>
        <span>Rempoah, Baturraden</span>
        <Link to="/status" className="font-bold underline underline-offset-2" data-testid="link-lacak">Lacak Pesanan</Link>
      </div>

      {/* Glass navbar */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#14452F]/90 border-b border-emerald-800/40 text-white">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 min-w-0" data-testid="brand-home">
            <img src="/foto/logo/logo.jpeg" alt="Logo Waroeng SR" className="w-10 h-10 rounded-full object-cover border border-white/30" />
            <span className="font-heading font-bold text-sm sm:text-base leading-tight truncate">Waroeng SR <span className="hidden md:inline text-[#D1E7DD] font-normal text-xs">· Tengkleng Djowo Mbah Sum</span></span>
          </Link>
          <nav className="hidden xl:flex items-center gap-1">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => `px-3 py-2 rounded-lg text-sm font-semibold transition ${isActive ? 'bg-white/15 text-white' : 'text-[#D1E7DD] hover:text-white hover:bg-white/10'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button data-testid="btn-open-cart" onClick={() => setCartOpen(true)} className="relative p-2.5 rounded-xl bg-white/10 hover:bg-white/20 transition" aria-label="Keranjang">
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && <span data-testid="cart-badge" className="absolute -top-1 -right-1 bg-[#D32F2F] text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">{cartCount}</span>}
            </button>
            <Link to="/pesan" className="hidden sm:inline-flex btn-red btn-sm">Pesan Sekarang</Link>
            <button className="xl:hidden p-2.5 rounded-xl bg-white/10" aria-label="Menu navigasi" data-testid="btn-mobile-menu" onClick={() => setMobileOpen(true)}>
              <MenuIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile nav panel */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" data-testid="mobile-nav-overlay" onClick={() => setMobileOpen(false)}>
          <div className="absolute right-0 top-0 h-full w-72 bg-white p-6 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <span className="font-heading font-bold text-[#14452F]">Navigasi</span>
              <button aria-label="Tutup" onClick={() => setMobileOpen(false)}><X className="w-5 h-5 text-[#14452F]" /></button>
            </div>
            <nav className="space-y-1">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} onClick={() => setMobileOpen(false)} className={({ isActive }) => `block px-4 py-2.5 rounded-xl text-sm font-semibold ${isActive ? 'bg-[#F2FBF5] text-[#14452F]' : 'text-[#4B6B5B] hover:bg-[#F2FBF5]'}`}>
                  {n.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-6 space-y-2 border-t border-[#E0EBE4] pt-4">
              <a href={settings.gofood} className="btn-ghost w-full btn-sm">Pesan lewat GoFood</a>
              <a href={settings.grabfood} className="btn-ghost w-full btn-sm">Pesan lewat GrabFood</a>
              <p className="text-[11px] text-[#4B6B5B]">Buka {settings.openHour}–{settings.closeHour} WIB</p>
              <Link to="/status" onClick={() => setMobileOpen(false)} className="block text-sm font-bold text-[#D32F2F]" data-testid="link-lacak-mobile">Lacak Pesanan →</Link>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-[#0F3524] text-white mt-12">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-12 grid gap-10 md:grid-cols-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img src="/foto/logo/logo.jpeg" alt="Logo Waroeng SR" className="w-10 h-10 rounded-full object-cover" />
              <span className="font-heading font-bold">Waroeng SR</span>
            </div>
            <p className="text-xs text-[#9BB8A9] leading-relaxed">Rumah makan halal bermasakan Jawa & Yogyakarta sejak 2015. Tengkleng Djowo Mbah Sum, Rempoah, Baturraden.</p>
          </div>
          <div>
            <p className="font-bold text-sm mb-3">Navigasi</p>
            <div className="grid grid-cols-2 gap-1 text-xs text-[#9BB8A9]">
              {NAV.map((n) => <Link key={n.to} to={n.to} className="hover:text-white py-0.5">{n.label}</Link>)}
              <Link to="/status" className="hover:text-white py-0.5">Status Pesanan</Link>
            </div>
          </div>
          <div className="text-xs text-[#9BB8A9] space-y-1.5">
            <p className="font-bold text-sm text-white mb-3">Jam & Lokasi</p>
            <p>Setiap hari {settings.openHour}–{settings.closeHour} WIB</p>
            <p>Jl. Raya Baturraden, Rempoah, Banyumas</p>
          </div>
          <div className="text-xs text-[#9BB8A9] space-y-2">
            <p className="font-bold text-sm text-white mb-3">Kontak</p>
            <a href={waLink} className="block hover:text-white" data-testid="footer-wa">WhatsApp: {waDisplay}</a>
            <a href={settings.instagram || 'https://instagram.com'} target="_blank" rel="noopener noreferrer" className="block hover:text-white">{instagramLabel(settings.instagram)}</a>
            <a href={settings.gofood} className="block hover:text-white">GoFood</a>
            <a href={settings.grabfood} className="block hover:text-white">GrabFood</a>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-[11px] text-[#9BB8A9]">
          © 2015–{new Date().getFullYear()} Waroeng SR & Tengkleng Djowo Mbah Sum
        </div>
      </footer>

      {/* Floating cart bar (mobile) */}
      {cartCount > 0 && (
        <button data-testid="floating-cart-bar" onClick={() => setCartOpen(true)} className="sm:hidden fixed bottom-4 inset-x-4 z-40 bg-[#D32F2F] text-white rounded-2xl px-5 py-3.5 font-bold text-sm shadow-xl flex justify-between items-center">
          <span>{cartCount} item · {rp(cartSubtotal)}</span>
          <span>Lihat Pesanan →</span>
        </button>
      )}

      <CartDrawer open={cartOpen} onOpenChange={setCartOpen} />
    </div>
  );
}
