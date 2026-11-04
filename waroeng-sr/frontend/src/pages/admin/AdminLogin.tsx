import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, ArrowLeft } from 'lucide-react';
import { useStore, type Role } from '@/lib/store';
import { toast } from 'sonner';

const QUICK: { u: string; p: string; label: string; role: Role }[] = [
  { u: 'owner', p: 'owner123', label: 'Masuk sebagai Pemilik', role: 'owner' },
  { u: 'admin', p: 'admin123', label: 'Masuk sebagai Admin', role: 'admin' },
  { u: 'kasir', p: 'kasir123', label: 'Masuk sebagai Kasir', role: 'kasir' },
  { u: 'dapur', p: 'dapur123', label: 'Masuk sebagai Dapur', role: 'dapur' },
];

export default function AdminLogin() {
  const { login } = useStore();
  const navigate = useNavigate();
  const [u, setU] = useState('');
  const [p, setP] = useState('');

  const doLogin = (user: string, pass: string) => {
    if (login(user, pass)) {
      toast.success('Berhasil masuk');
      navigate('/admin');
    } else {
      toast.error('Username atau kata sandi salah');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] grid lg:grid-cols-2">
      {/* Kiri: branding */}
      <div className="bg-gradient-to-br from-[#14452F] via-[#0F3524] to-[#0A2418] text-white p-10 lg:p-16 flex flex-col justify-between">
        <Link to="/" className="flex items-center gap-2 text-sm text-[#9BB8A9] hover:text-white w-fit" data-testid="login-back">
          <ArrowLeft className="w-4 h-4" /> Kembali ke website
        </Link>
        <div className="space-y-5 py-10">
          <img src="/foto/logo/logo.jpeg" alt="Logo Waroeng SR" className="w-16 h-16 rounded-full object-cover border-2 border-white/30" />
          <h1 className="font-heading font-bold text-4xl leading-tight">Waroeng SR<br />& Tengkleng Djowo Mbah Sum</h1>
          <p className="text-[#C2DDD0] text-sm max-w-sm leading-relaxed">Panel admin, kasir, dan dapur. Kelola pesanan, reservasi, menu, promo, stok, dan laporan resto.</p>
        </div>
        <p className="text-xs text-[#9BB8A9]">Rempoah, Baturraden · Buka 09.00–20.00 WIB</p>
      </div>

      {/* Kanan: form */}
      <div className="flex items-center justify-center p-8">
        <div className="w-full max-w-sm space-y-6">
          <div>
            <p className="overline-b">Panel Internal</p>
            <h2 className="h-serif text-3xl mt-1">Masuk</h2>
          </div>
          <form
            className="space-y-4"
            data-testid="admin-login-form"
            onSubmit={(e) => { e.preventDefault(); doLogin(u, p); }}
          >
            <div>
              <label className="label-b">Email atau Username</label>
              <input value={u} onChange={(e) => setU(e.target.value)} placeholder="admin" data-testid="login-username" className="input-b" required />
            </div>
            <div>
              <label className="label-b">Kata Sandi</label>
              <input type="password" value={p} onChange={(e) => setP(e.target.value)} placeholder="••••••••" data-testid="login-password" className="input-b" required />
            </div>
            <button type="submit" className="btn-dark w-full" data-testid="btn-login"><LogIn className="w-4 h-4" /> Masuk</button>
          </form>
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-[#4B6B5B] uppercase tracking-wider">Akun demo</p>
            {QUICK.map((q) => (
              <button key={q.u} data-testid={`quick-login-${q.role}`} onClick={() => doLogin(q.u, q.p)} className="btn-ghost w-full justify-start">
                {q.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
