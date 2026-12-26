import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import DatePicker from 'react-multi-date-picker';
import DateObject from 'react-date-object';
import persian from 'react-date-object/calendars/persian';
import persian_fa from 'react-date-object/locales/persian_fa';
import {
  Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpLeft, BarChart3, Bell, BriefcaseBusiness,
  CalendarDays, Check, ChevronDown, CircleDollarSign, Coins, CreditCard, Home, Landmark,
  LogOut, Menu, Pencil, Plus, RefreshCw, Search, Settings, ShieldCheck, Trash2, TrendingDown,
  TrendingUp, Wallet, X, Layers3, MapPin, Car, Building2, CircleHelp
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { formatGoldSot, formatMoney, jalaliToGregorian, todayJalali, weekRangeFor } from './lib/date';
import type { Account, AccountKind, Asset, Transaction, TransactionKind } from './types';

const navItems = [
  { id: 'dashboard', label: 'داشبورد', icon: Home },
  { id: 'transactions', label: 'تراکنش‌ها', icon: Activity },
  { id: 'accounts', label: 'حساب‌ها و منابع', icon: Wallet },
  { id: 'assets', label: 'دارایی‌ها', icon: Layers3 },
  { id: 'reports', label: 'گزارش‌ها', icon: BarChart3 }
] as const;
type Page = typeof navItems[number]['id'];
type Modal = 'transaction' | 'account' | 'asset' | null;

const blankTx = () => ({
  id: '', kind: 'expense' as TransactionKind, account_id: '', counter_account_id: '', amount_toman: '',
  gold_grams: '', gold_sot: '', category: 'سایر', description: '', date: new DateObject({ calendar: persian, locale: persian_fa }) as DateObject | null
});

function moneyValue(v: number) { return `${formatMoney(v)} تومان`; }
function goldValue(account: Account) { return (Number(account.balance_gold_sot || 0) / 1000) * Number(account.gold_price_per_gram_toman || 0); }
function accountValue(account: Account) { return account.kind === 'gold' ? goldValue(account) : Number(account.balance_toman || 0); }

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [page, setPage] = useState<Page>('dashboard');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [search, setSearch] = useState('');
  const [reportType, setReportType] = useState<'day' | 'week' | 'month' | 'year'>('month');
  const [reportDate, setReportDate] = useState<DateObject | null>(new DateObject({ calendar: persian, locale: persian_fa }));
  const [txForm, setTxForm] = useState(blankTx);
  const [accountForm, setAccountForm] = useState({ name: '', kind: 'bank' as AccountKind, bank_name: '', opening_toman: '', gold_grams: '', gold_sot: '', gold_price: '' });
  const [assetForm, setAssetForm] = useState({ title: '', asset_type: 'ملک', location: '', description: '', area_sqm: '', value_toman: '' });
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authBusy, setAuthBusy] = useState(false);

  const notify = (text: string) => { setMessage(text); window.setTimeout(() => setMessage(''), 3500); };

  const loadData = useCallback(async () => {
    if (!supabase || !user) return;
    setLoading(true);
    const [a, t, s] = await Promise.all([
      supabase.from('accounts').select('*').order('created_at', { ascending: true }),
      supabase.from('transactions').select('*').order('transaction_date', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('assets').select('*').order('created_at', { ascending: false })
    ]);
    if (a.error || t.error || s.error) notify(a.error?.message || t.error?.message || s.error?.message || 'خطا در دریافت اطلاعات');
    const aa = (a.data || []) as Account[];
    const byId = new Map(aa.map(x => [x.id, x]));
    setAccounts(aa);
    setTransactions(((t.data || []) as Transaction[]).map(x => ({ ...x, account: byId.get(x.account_id), counter_account: x.counter_account_id ? byId.get(x.counter_account_id) || null : null })));
    setAssets((s.data || []) as Asset[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user || null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user || null));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (user) loadData(); }, [user, loadData]);

  useEffect(() => {
    if (!supabase || !user) return;
    const channel = supabase.channel('finance-live-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assets' }, () => loadData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, loadData]);

  const totalLiquid = useMemo(() => accounts.reduce((sum, a) => sum + accountValue(a), 0), [accounts]);
  const totalCash = useMemo(() => accounts.filter(a => a.kind !== 'gold').reduce((sum, a) => sum + Number(a.balance_toman || 0), 0), [accounts]);
  const totalGold = useMemo(() => accounts.filter(a => a.kind === 'gold').reduce((sum, a) => sum + goldValue(a), 0), [accounts]);
  const totalAssets = totalLiquid + assets.reduce((sum, a) => sum + Number(a.value_toman || 0), 0);
  const today = todayJalali();
  const monthPrefix = today.slice(0, 7);
  const monthTransactions = transactions.filter(t => t.jalali_date?.startsWith(monthPrefix));
  const monthIncome = monthTransactions.filter(t => t.kind === 'income').reduce((s, t) => s + Number(t.amount_toman || 0), 0);
  const monthExpense = monthTransactions.filter(t => t.kind === 'expense').reduce((s, t) => s + Number(t.amount_toman || 0), 0);

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
    setAuthBusy(false);
    if (error) notify('ورود انجام نشد: ' + error.message);
  };

  const signUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (authPassword.length < 6) return notify('رمز عبور باید حداقل ۶ کاراکتر باشد.');
    setAuthBusy(true);
    const { data, error } = await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword, options: { emailRedirectTo: window.location.href } });
    setAuthBusy(false);
    if (error) return notify('ساخت حساب انجام نشد: ' + error.message);
    if (!data.session) notify('حساب ساخته شد؛ ایمیلت را برای تأیید باز کن، سپس وارد شو.');
    else notify('حساب ساخته شد. خوش آمدی!');
    setAuthMode('login');
  };

  const signOut = async () => { if (supabase) await supabase.auth.signOut(); setAccounts([]); setTransactions([]); setAssets([]); };

  const openNewTransaction = (kind: TransactionKind) => {
    setEditingTx(null);
    setTxForm({ ...blankTx(), kind, account_id: accounts[0]?.id || '' });
    setModal('transaction');
  };

  const openEditTransaction = (tx: Transaction) => {
    const d = new DateObject({ date: tx.jalali_date, format: 'YYYY/MM/DD', calendar: persian, locale: persian_fa });
    setEditingTx(tx);
    setTxForm({
      id: tx.id, kind: tx.kind, account_id: tx.account_id, counter_account_id: tx.counter_account_id || '',
      amount_toman: tx.amount_toman ? String(tx.amount_toman) : '', gold_grams: String(Math.floor(Number(tx.gold_sot || 0) / 1000)),
      gold_sot: String(Number(tx.gold_sot || 0) % 1000), category: tx.category || 'سایر', description: tx.description || '', date: d
    });
    setModal('transaction');
  };

  const saveTransaction = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const account = accounts.find(a => a.id === txForm.account_id);
    if (!account) return notify('ابتدا یک حساب انتخاب کن یا حساب جدید بساز.');
    const counter = accounts.find(a => a.id === txForm.counter_account_id);
    if (txForm.kind === 'transfer' && (!counter || counter.id === account.id)) return notify('حساب مقصد انتقال را درست انتخاب کن.');
    const goldSot = Math.max(0, Number(txForm.gold_grams || 0) * 1000 + Number(txForm.gold_sot || 0));
    const amount = Math.max(0, Number(txForm.amount_toman || 0));
    if (account.kind === 'gold' && goldSot <= 0) return notify('برای حساب طلا، مقدار گرم و سوت را وارد کن.');
    if (account.kind !== 'gold' && amount <= 0) return notify('مبلغ را به تومان وارد کن.');
    if (txForm.kind === 'transfer' && counter?.kind === 'gold' && goldSot <= 0) return notify('برای انتقال به حساب طلا، مقدار طلا را وارد کن.');
    if (txForm.kind === 'transfer' && counter?.kind !== 'gold' && amount <= 0) return notify('برای انتقال به حساب بانکی یا نقدی، مبلغ را وارد کن.');
    setBusy(true);
    const payload = {
      user_id: user.id, kind: txForm.kind, account_id: account.id,
      counter_account_id: txForm.kind === 'transfer' ? counter?.id : null,
      amount_toman: amount, gold_sot: goldSot,
      category: txForm.kind === 'transfer' ? 'انتقال بین حساب‌ها' : txForm.category.trim() || 'سایر',
      description: txForm.description.trim(), transaction_date: jalaliToGregorian(txForm.date),
      jalali_date: txForm.date?.format('YYYY/MM/DD') || today
    };
    const result = editingTx
      ? await supabase.from('transactions').update(payload).eq('id', editingTx.id)
      : await supabase.from('transactions').insert(payload);
    setBusy(false);
    if (result.error) return notify('ثبت انجام نشد: ' + result.error.message);
    setModal(null); notify(editingTx ? 'تراکنش ویرایش شد.' : 'تراکنش ذخیره شد.'); await loadData();
  };

  const deleteTransaction = async (tx: Transaction) => {
    if (!supabase || !window.confirm('این تراکنش حذف شود؟ موجودی حساب نیز به‌صورت خودکار اصلاح می‌شود.')) return;
    const { error } = await supabase.from('transactions').delete().eq('id', tx.id);
    if (error) notify('حذف انجام نشد: ' + error.message); else { notify('تراکنش حذف شد.'); loadData(); }
  };

  const openNewAccount = () => {
    setEditingAccount(null);
    setAccountForm({ name: '', kind: 'bank', bank_name: '', opening_toman: '', gold_grams: '', gold_sot: '', gold_price: '' });
    setModal('account');
  };
  const openEditAccount = (a: Account) => {
    setEditingAccount(a);
    setAccountForm({ name: a.name, kind: a.kind, bank_name: a.bank_name || '', opening_toman: '', gold_grams: '', gold_sot: '', gold_price: String(a.gold_price_per_gram_toman || '') });
    setModal('account');
  };
  const saveAccount = async (e: FormEvent) => {
    e.preventDefault(); if (!supabase) return;
    setBusy(true);
    const common = { name: accountForm.name.trim(), kind: accountForm.kind, bank_name: accountForm.kind === 'bank' ? accountForm.bank_name.trim() : null, gold_price_per_gram_toman: Number(accountForm.gold_price || 0) };
    const payload = editingAccount ? common : {
      ...common, user_id: user.id,
      balance_toman: accountForm.kind === 'gold' ? 0 : Number(accountForm.opening_toman || 0),
      balance_gold_sot: accountForm.kind === 'gold' ? Number(accountForm.gold_grams || 0) * 1000 + Number(accountForm.gold_sot || 0) : 0
    };
    const result = editingAccount ? await supabase.from('accounts').update(common).eq('id', editingAccount.id) : await supabase.from('accounts').insert(payload);
    setBusy(false);
    if (result.error) return notify('ذخیره حساب انجام نشد: ' + result.error.message);
    setModal(null); notify(editingAccount ? 'حساب ویرایش شد.' : 'حساب جدید اضافه شد.'); loadData();
  };
  const deleteAccount = async (a: Account) => {
    if (!supabase || !window.confirm(`حساب «${a.name}» حذف شود؟ حسابی که تراکنش دارد قابل حذف نیست.`)) return;
    const { error } = await supabase.from('accounts').delete().eq('id', a.id);
    if (error) notify('حذف حساب انجام نشد؛ احتمالاً تراکنش مرتبط دارد.'); else { notify('حساب حذف شد.'); loadData(); }
  };

  const openNewAsset = () => { setEditingAsset(null); setAssetForm({ title: '', asset_type: 'ملک', location: '', description: '', area_sqm: '', value_toman: '' }); setModal('asset'); };
  const openEditAsset = (a: Asset) => { setEditingAsset(a); setAssetForm({ title: a.title, asset_type: a.asset_type, location: a.location || '', description: a.description || '', area_sqm: a.area_sqm ? String(a.area_sqm) : '', value_toman: String(a.value_toman || '') }); setModal('asset'); };
  const saveAsset = async (e: FormEvent) => {
    e.preventDefault(); if (!supabase) return;
    setBusy(true);
    const payload = { user_id: user.id, title: assetForm.title.trim(), asset_type: assetForm.asset_type, location: assetForm.location.trim(), description: assetForm.description.trim(), area_sqm: assetForm.area_sqm ? Number(assetForm.area_sqm) : null, value_toman: Number(assetForm.value_toman || 0) };
    const result = editingAsset ? await supabase.from('assets').update(payload).eq('id', editingAsset.id) : await supabase.from('assets').insert(payload);
    setBusy(false);
    if (result.error) return notify('ذخیره دارایی انجام نشد: ' + result.error.message);
    setModal(null); notify(editingAsset ? 'دارایی ویرایش شد.' : 'دارایی ثبت شد.'); loadData();
  };
  const deleteAsset = async (a: Asset) => {
    if (!supabase || !window.confirm(`دارایی «${a.title}» حذف شود؟`)) return;
    const { error } = await supabase.from('assets').delete().eq('id', a.id);
    if (error) notify('حذف دارایی انجام نشد: ' + error.message); else { notify('دارایی حذف شد.'); loadData(); }
  };

  const reportRows = useMemo(() => {
    const iso = jalaliToGregorian(reportDate);
    if (reportType === 'day') return transactions.filter(t => t.jalali_date === (reportDate?.format('YYYY/MM/DD') || today));
    if (reportType === 'week') { const r = weekRangeFor(iso); return transactions.filter(t => t.transaction_date >= r.start && t.transaction_date <= r.end); }
    if (reportType === 'month') { const p = reportDate?.format('YYYY/MM') || today.slice(0, 7); return transactions.filter(t => t.jalali_date?.startsWith(p)); }
    const y = reportDate?.format('YYYY') || today.slice(0, 4); return transactions.filter(t => t.jalali_date?.startsWith(y));
  }, [transactions, reportType, reportDate, today]);
  const reportIncome = reportRows.filter(t => t.kind === 'income').reduce((s, t) => s + Number(t.amount_toman || 0), 0);
  const reportExpense = reportRows.filter(t => t.kind === 'expense').reduce((s, t) => s + Number(t.amount_toman || 0), 0);

  const filteredTransactions = transactions.filter(t => `${t.description} ${t.category} ${t.jalali_date}`.toLowerCase().includes(search.toLowerCase()));

  if (!isSupabaseConfigured) return <SetupScreen />;
  if (!user) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark"><Wallet size={28} /></div><div className="eyebrow">مدیریت مالی شخصی</div><h1>{authMode === 'login' ? 'خوش برگشتی' : 'ساخت حساب حساب‌یار'}</h1><p>{authMode === 'login' ? 'برای مشاهده حساب‌ها و دارایی‌ها وارد حساب کاربری خودت شو.' : 'با ایمیل و یک رمز عبور امن، حساب شخصی خودت را بساز.'}</p><form onSubmit={authMode === 'login' ? signIn : signUp} className="form-stack"><label>ایمیل<input type="email" autoComplete="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="name@example.com" required /></label><label>رمز عبور<input type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="حداقل ۶ کاراکتر" minLength={6} required /></label><button className="primary-btn full" disabled={authBusy}>{authBusy ? 'لطفاً صبر کن...' : authMode === 'login' ? 'ورود به حساب' : 'ساخت حساب جدید'}</button></form><button className="auth-switch" onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}>{authMode === 'login' ? 'حساب نداری؟ ساخت حساب جدید' : 'قبلاً حساب ساخته‌ای؟ ورود'}</button><small>اطلاعات مالی هر کاربر با حساب کاربری خودش محافظت می‌شود.</small></div></div>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><TrendingUp size={25} /></div><div><strong>حساب‌یار</strong><span>مدیریت مالی شخصی</span></div></div>
      <div className="side-caption">منوی اصلی</div>
      <nav>{navItems.map(item => <button key={item.id} className={`nav-link ${page === item.id ? 'active' : ''}`} onClick={() => setPage(item.id)}><item.icon size={19} /><span>{item.label}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="sync-pill"><span className="live-dot" /> ذخیره‌سازی آنلاین فعال</div><button className="nav-link logout" onClick={signOut}><LogOut size={18} /><span>خروج از حساب</span></button><div className="version">نسخه ۱.۰ · حساب‌یار</div></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div><div className="eyebrow">پنل مدیریت مالی</div><h1>{navItems.find(n => n.id === page)?.label}</h1></div><div className="top-actions"><div className="today-chip"><CalendarDays size={16} /> {today}</div><button className="icon-btn" onClick={loadData} title="به‌روزرسانی"><RefreshCw size={18} /></button><div className="avatar">{(user.email || 'م').slice(0, 1).toUpperCase()}</div></div></header>
      {loading && <div className="loading-line"><span /></div>}

      {page === 'dashboard' && <>
        <section className="welcome-row"><div><h2>سلام، خوش اومدی <span>✦</span></h2><p>این خلاصه وضعیت مالی و دارایی‌های توست.</p></div><button className="outline-btn" onClick={() => setPage('reports')}><BarChart3 size={17} /> مشاهده گزارش‌ها</button></section>
        <section className="summary-grid">
          <SummaryCard title="مجموع کل دارایی‌ها" value={moneyValue(totalAssets)} icon={<Wallet />} tone="green" note="حساب‌ها + طلا + سایر دارایی‌ها" />
          <SummaryCard title="دارایی نقدی و بانکی" value={moneyValue(totalCash)} icon={<CreditCard />} tone="blue" note={`${accounts.filter(a => a.kind !== 'gold').length} منبع مالی`} />
          <SummaryCard title="ارزش روز طلا" value={moneyValue(totalGold)} icon={<Coins />} tone="gold" note={formatGoldSot(accounts.filter(a => a.kind === 'gold').reduce((s, a) => s + Number(a.balance_gold_sot || 0), 0))} />
          <SummaryCard title="دارایی‌های غیرنقدی" value={moneyValue(assets.reduce((s, a) => s + Number(a.value_toman || 0), 0))} icon={<Building2 />} tone="purple" note={`${assets.length} دارایی ثبت‌شده`} />
        </section>
        <section className="quick-actions"><div><span className="eyebrow">ثبت سریع</span><h3>تراکنش جدید داری؟</h3><p>در چند ثانیه ثبت کن؛ گزارش‌ها و موجودی‌ها خودکار به‌روز می‌شوند.</p></div><div className="quick-buttons"><button className="income-btn" onClick={() => openNewTransaction('income')}><Plus size={19} /> ثبت درآمد</button><button className="expense-btn" onClick={() => openNewTransaction('expense')}><Plus size={19} /> ثبت هزینه</button><button className="transfer-btn" onClick={() => openNewTransaction('transfer')}><ArrowLeftRight size={18} /> انتقال بین حساب‌ها</button></div></section>
        <section className="dashboard-grid">
          <div className="panel accounts-panel"><PanelTitle title="حساب‌ها و منابع مالی" action="مدیریت حساب‌ها" onAction={() => setPage('accounts')} /><div className="account-list">{accounts.length ? accounts.slice(0, 5).map(a => <AccountLine key={a.id} account={a} />) : <EmptyState text="هنوز حسابی ثبت نکرده‌ای." action="افزودن حساب" onClick={openNewAccount} />}</div></div>
          <div className="panel month-panel"><PanelTitle title="عملکرد ماه جاری" action="گزارش کامل" onAction={() => setPage('reports')} /><div className="month-total-row"><div><span>درآمد ماه</span><strong className="positive">{formatMoney(monthIncome)} <small>تومان</small></strong></div><div><span>هزینه ماه</span><strong className="negative">{formatMoney(monthExpense)} <small>تومان</small></strong></div></div><div className="bar-track"><div className="income-bar" style={{ width: `${monthIncome + monthExpense ? monthIncome / (monthIncome + monthExpense) * 100 : 0}%` }} /></div><div className="bar-legend"><span><i className="dot-green" /> درآمد</span><span><i className="dot-red" /> هزینه</span></div><div className="net-row"><span>خالص جریان نقدی</span><strong className={monthIncome - monthExpense >= 0 ? 'positive' : 'negative'}>{formatMoney(monthIncome - monthExpense)} تومان</strong></div></div>
        </section>
        <section className="panel recent-panel"><PanelTitle title="آخرین تراکنش‌ها" action="مشاهده همه" onAction={() => setPage('transactions')} /><TransactionTable rows={transactions.slice(0, 6)} onEdit={openEditTransaction} onDelete={deleteTransaction} /></section>
      </>}

      {page === 'transactions' && <section className="panel page-panel"><div className="page-toolbar"><div><h2>همه تراکنش‌ها</h2><p>هر تراکنش فقط یک‌بار ثبت می‌شود و در تمام گزارش‌ها محاسبه خواهد شد.</p></div><div className="toolbar-actions"><div className="search-box"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="جست‌وجو در تراکنش‌ها" /></div><button className="primary-btn" onClick={() => openNewTransaction('expense')}><Plus size={17} /> ثبت تراکنش</button></div></div><TransactionTable rows={filteredTransactions} onEdit={openEditTransaction} onDelete={deleteTransaction} /></section>}

      {page === 'accounts' && <section className="page-panel"><div className="page-toolbar"><div><h2>حساب‌ها و منابع مالی</h2><p>بانک، پول نقد و طلا را با موجودی اولیه مدیریت کن.</p></div><button className="primary-btn" onClick={openNewAccount}><Plus size={17} /> افزودن منبع مالی</button></div><div className="summary-grid compact"><SummaryCard title="مجموع بانک و نقد" value={moneyValue(totalCash)} icon={<Landmark />} tone="blue" /><SummaryCard title="مجموع ارزش طلا" value={moneyValue(totalGold)} icon={<Coins />} tone="gold" /><SummaryCard title="تعداد منابع" value={formatMoney(accounts.length)} icon={<Wallet />} tone="green" /></div><div className="account-cards">{accounts.map(a => <div className="panel account-card" key={a.id}><div className="account-card-top"><div className={`account-icon ${a.kind}`}><AccountIcon kind={a.kind} /></div><div className="account-card-name"><strong>{a.name}</strong><span>{a.kind === 'bank' ? (a.bank_name || 'حساب بانکی') : a.kind === 'cash' ? 'وجه نقد' : 'حساب طلا'}</span></div><div className="row-actions"><button className="icon-btn small" onClick={() => openEditAccount(a)}><Pencil size={15} /></button><button className="icon-btn small danger" onClick={() => deleteAccount(a)}><Trash2 size={15} /></button></div></div><strong className="account-balance">{a.kind === 'gold' ? formatGoldSot(a.balance_gold_sot) : moneyValue(a.balance_toman)}</strong>{a.kind === 'gold' && <div className="account-sub">ارزش تقریبی: {moneyValue(goldValue(a))} · قیمت هر گرم: {formatMoney(a.gold_price_per_gram_toman)}</div>}</div>)}</div>{!accounts.length && <div className="panel empty-large"><EmptyState text="برای شروع، اولین حساب بانکی، نقدی یا طلای خودت را اضافه کن." action="افزودن حساب" onClick={openNewAccount} /></div>}</section>}

      {page === 'assets' && <section className="page-panel"><div className="page-toolbar"><div><h2>دارایی‌های غیرنقدی</h2><p>ملک، زمین، خودرو و هر دارایی دیگری را با ارزش روز ثبت کن.</p></div><button className="primary-btn" onClick={openNewAsset}><Plus size={17} /> افزودن دارایی</button></div><div className="asset-total panel"><div className="asset-total-icon"><BriefcaseBusiness /></div><div><span>ارزش مجموع دارایی‌های غیرنقدی</span><strong>{moneyValue(assets.reduce((s, a) => s + Number(a.value_toman || 0), 0))}</strong></div></div><div className="asset-grid">{assets.map(a => <div className="panel asset-card" key={a.id}><div className="asset-card-head"><div className="asset-icon"><AssetIcon type={a.asset_type} /></div><div className="row-actions"><button className="icon-btn small" onClick={() => openEditAsset(a)}><Pencil size={15} /></button><button className="icon-btn small danger" onClick={() => deleteAsset(a)}><Trash2 size={15} /></button></div></div><span className="asset-type">{a.asset_type}</span><h3>{a.title}</h3>{a.location && <p className="asset-location"><MapPin size={14} /> {a.location}</p>}{a.area_sqm && <p className="asset-location">مساحت: {formatMoney(a.area_sqm)} متر مربع</p>}<strong className="asset-value">{moneyValue(a.value_toman)}</strong>{a.description && <p className="asset-desc">{a.description}</p>}</div>)}</div>{!assets.length && <div className="panel empty-large"><EmptyState text="هنوز دارایی غیرنقدی ثبت نشده است." action="ثبت اولین دارایی" onClick={openNewAsset} /></div>}</section>}

      {page === 'reports' && <section className="page-panel"><div className="page-toolbar"><div><h2>گزارش‌های مالی</h2><p>بازه گزارش را انتخاب کن؛ هفته از شنبه تا جمعه محاسبه می‌شود.</p></div><div className="report-filters"><select value={reportType} onChange={e => setReportType(e.target.value as any)}><option value="day">روزانه</option><option value="week">هفتگی (شنبه تا جمعه)</option><option value="month">ماهانه</option><option value="year">سالانه</option></select><DatePicker value={reportDate} onChange={setReportDate} calendar={persian} locale={persian_fa} calendarPosition="bottom-right" inputClass="date-input" /></div></div><div className="summary-grid compact"><SummaryCard title="مجموع درآمد" value={moneyValue(reportIncome)} icon={<TrendingUp />} tone="green" /><SummaryCard title="مجموع هزینه" value={moneyValue(reportExpense)} icon={<TrendingDown />} tone="red" /><SummaryCard title="مانده خالص" value={moneyValue(reportIncome - reportExpense)} icon={<CircleDollarSign />} tone="blue" /></div><div className="panel report-breakdown"><PanelTitle title="جزئیات تراکنش‌های این بازه" /><div className="report-meta">{reportType === 'day' ? `روز ${reportDate?.format('YYYY/MM/DD')}` : reportType === 'month' ? `ماه ${reportDate?.format('MMMM YYYY')}` : reportType === 'year' ? `سال ${reportDate?.format('YYYY')}` : 'هفته انتخاب‌شده · شنبه تا جمعه'} <span>{formatMoney(reportRows.length)} تراکنش</span></div><TransactionTable rows={reportRows} onEdit={openEditTransaction} onDelete={deleteTransaction} /></div></section>}

      <footer className="footer-note"><ShieldCheck size={14} /> اطلاعات در حساب اختصاصی تو و در Supabase ذخیره می‌شود.</footer>
    </main>

    <nav className="mobile-nav">{navItems.map(item => <button key={item.id} className={page === item.id ? 'selected' : ''} onClick={() => setPage(item.id)}><item.icon size={19} /><span>{item.label}</span></button>)}</nav>
    <button className="floating-add" onClick={() => openNewTransaction('expense')} aria-label="ثبت سریع تراکنش"><Plus size={24} /></button>
    {message && <div className="toast"><Check size={17} /> {message}</div>}

    {modal && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null); }}><div className="modal-card"><div className="modal-head"><div><span className="eyebrow">{modal === 'transaction' ? 'مدیریت تراکنش' : modal === 'account' ? 'مدیریت منابع مالی' : 'مدیریت دارایی'}</span><h2>{modal === 'transaction' ? (editingTx ? 'ویرایش تراکنش' : 'ثبت تراکنش جدید') : modal === 'account' ? (editingAccount ? 'ویرایش حساب' : 'افزودن منبع مالی') : (editingAsset ? 'ویرایش دارایی' : 'افزودن دارایی جدید')}</h2></div><button className="icon-btn" onClick={() => setModal(null)}><X size={20} /></button></div>
      {modal === 'transaction' && <form className="form-stack" onSubmit={saveTransaction}>
        <div className="segmented"><button type="button" className={txForm.kind === 'expense' ? 'active expense' : ''} onClick={() => setTxForm({ ...txForm, kind: 'expense' })}>هزینه</button><button type="button" className={txForm.kind === 'income' ? 'active income' : ''} onClick={() => setTxForm({ ...txForm, kind: 'income' })}>درآمد</button><button type="button" className={txForm.kind === 'transfer' ? 'active transfer' : ''} onClick={() => setTxForm({ ...txForm, kind: 'transfer' })}>انتقال</button></div>
        <label>تاریخ تراکنش<DatePicker value={txForm.date} onChange={date => setTxForm({ ...txForm, date })} calendar={persian} locale={persian_fa} calendarPosition="bottom-right" inputClass="date-input" /></label>
        <label>حساب مبدأ / منبع<select value={txForm.account_id} onChange={e => setTxForm({ ...txForm, account_id: e.target.value })} required><option value="">انتخاب حساب</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name} · {a.kind === 'gold' ? 'طلا' : a.kind === 'cash' ? 'نقدی' : 'بانک'}</option>)}</select></label>
        {txForm.kind === 'transfer' && <label>حساب مقصد<select value={txForm.counter_account_id} onChange={e => setTxForm({ ...txForm, counter_account_id: e.target.value })} required><option value="">انتخاب حساب مقصد</option>{accounts.filter(a => a.id !== txForm.account_id).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        <div className="two-fields"><label>مبلغ (تومان)<input type="number" min="0" inputMode="numeric" value={txForm.amount_toman} onChange={e => setTxForm({ ...txForm, amount_toman: e.target.value })} placeholder="مثلاً ۲۵۰۰۰۰" /></label><label>دسته‌بندی<input value={txForm.category} onChange={e => setTxForm({ ...txForm, category: e.target.value })} placeholder="خوراک، حقوق، حمل‌ونقل..." /></label></div>
        {accounts.find(a => a.id === txForm.account_id)?.kind === 'gold' || (txForm.kind === 'transfer' && accounts.find(a => a.id === txForm.counter_account_id)?.kind === 'gold') ? <div className="gold-inputs"><div className="gold-help"><Coins size={16} /> مقدار طلا را دقیق به گرم و سوت وارد کن؛ هر گرم برابر ۱۰۰۰ سوت است.</div><div className="two-fields"><label>گرم<input type="number" min="0" value={txForm.gold_grams} onChange={e => setTxForm({ ...txForm, gold_grams: e.target.value })} placeholder="مثلاً ۱۰" /></label><label>سوت<input type="number" min="0" max="999" value={txForm.gold_sot} onChange={e => setTxForm({ ...txForm, gold_sot: e.target.value })} placeholder="مثلاً ۲۵۰" /></label></div></div> : null}
        <label>شرح / بابت چه چیزی؟<textarea value={txForm.description} onChange={e => setTxForm({ ...txForm, description: e.target.value })} placeholder="توضیح کوتاه درباره این تراکنش..." rows={2} /></label>
        <div className="form-actions"><button type="button" className="ghost-btn" onClick={() => setModal(null)}>انصراف</button><button className="primary-btn" disabled={busy}>{busy ? 'در حال ذخیره...' : editingTx ? 'ذخیره تغییرات' : 'ثبت و ذخیره'}</button></div>
      </form>}
      {modal === 'account' && <form className="form-stack" onSubmit={saveAccount}>
        <label>نوع منبع مالی<select value={accountForm.kind} onChange={e => setAccountForm({ ...accountForm, kind: e.target.value as AccountKind })} disabled={!!editingAccount}><option value="bank">حساب بانکی</option><option value="cash">پول نقد</option><option value="gold">طلا</option></select></label>
        <label>نام حساب<input value={accountForm.name} onChange={e => setAccountForm({ ...accountForm, name: e.target.value })} placeholder="مثلاً بانک ملت، کیف پول، طلای من" required /></label>
        {accountForm.kind === 'bank' && <label>نام بانک<input value={accountForm.bank_name} onChange={e => setAccountForm({ ...accountForm, bank_name: e.target.value })} placeholder="مثلاً ملت" /></label>}
        {!editingAccount && accountForm.kind !== 'gold' && <label>موجودی اولیه (تومان)<input type="number" min="0" value={accountForm.opening_toman} onChange={e => setAccountForm({ ...accountForm, opening_toman: e.target.value })} placeholder="۰" /></label>}
        {accountForm.kind === 'gold' && <><div className="two-fields"><label>موجودی اولیه · گرم<input type="number" min="0" value={accountForm.gold_grams} onChange={e => setAccountForm({ ...accountForm, gold_grams: e.target.value })} placeholder="۱۰" disabled={!!editingAccount} /></label><label>سوت<input type="number" min="0" max="999" value={accountForm.gold_sot} onChange={e => setAccountForm({ ...accountForm, gold_sot: e.target.value })} placeholder="۰" disabled={!!editingAccount} /></label></div><label>قیمت هر گرم طلا (تومان)<input type="number" min="0" value={accountForm.gold_price} onChange={e => setAccountForm({ ...accountForm, gold_price: e.target.value })} placeholder="قیمت روز هر گرم" /></label></>}
        {editingAccount && <p className="form-hint">برای اصلاح موجودی، یک تراکنش درآمد، هزینه یا انتقال ثبت کن تا سابقه حساب‌ها دقیق بماند.</p>}
        <div className="form-actions"><button type="button" className="ghost-btn" onClick={() => setModal(null)}>انصراف</button><button className="primary-btn" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ذخیره حساب'}</button></div>
      </form>}
      {modal === 'asset' && <form className="form-stack" onSubmit={saveAsset}>
        <label>نوع دارایی<select value={assetForm.asset_type} onChange={e => setAssetForm({ ...assetForm, asset_type: e.target.value })}><option>ملک</option><option>زمین</option><option>خودرو</option><option>سهام و سرمایه‌گذاری</option><option>لوازم ارزشمند</option><option>سایر</option></select></label>
        <label>عنوان دارایی<input value={assetForm.title} onChange={e => setAssetForm({ ...assetForm, title: e.target.value })} placeholder="مثلاً زمین ۱۶۰ متری" required /></label>
        <label>موقعیت / نشانی<input value={assetForm.location} onChange={e => setAssetForm({ ...assetForm, location: e.target.value })} placeholder="مثلاً قم، منطقه ..." /></label>
        <div className="two-fields"><label>مساحت (متر مربع)<input type="number" min="0" value={assetForm.area_sqm} onChange={e => setAssetForm({ ...assetForm, area_sqm: e.target.value })} placeholder="اختیاری" /></label><label>ارزش روز (تومان)<input type="number" min="0" value={assetForm.value_toman} onChange={e => setAssetForm({ ...assetForm, value_toman: e.target.value })} placeholder="ارزش تقریبی" required /></label></div>
        <label>توضیحات<textarea rows={2} value={assetForm.description} onChange={e => setAssetForm({ ...assetForm, description: e.target.value })} placeholder="جزئیات تکمیلی..." /></label>
        <div className="form-actions"><button type="button" className="ghost-btn" onClick={() => setModal(null)}>انصراف</button><button className="primary-btn" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ذخیره دارایی'}</button></div>
      </form>}
    </div></div>}
  </div>;
}

function SummaryCard({ title, value, icon, tone, note }: { title: string; value: string; icon: ReactNode; tone: string; note?: string }) {
  return <div className={`summary-card ${tone}`}><div className="summary-top"><span>{title}</span><div className="summary-icon">{icon}</div></div><strong>{value}</strong>{note && <small>{note}</small>}</div>;
}
function PanelTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) { return <div className="panel-title"><h3>{title}</h3>{action && <button onClick={onAction}>{action} <ArrowUpLeft size={14} /></button>}</div>; }
function AccountIcon({ kind }: { kind: AccountKind }) { return kind === 'gold' ? <Coins size={21} /> : kind === 'cash' ? <Wallet size={21} /> : <Landmark size={21} />; }
function AssetIcon({ type }: { type: string }) { return type.includes('خودرو') ? <Car size={20} /> : type.includes('ملک') || type.includes('زمین') ? <Building2 size={20} /> : <BriefcaseBusiness size={20} />; }
function AccountLine({ account }: { account: Account }) { return <div className="account-line"><div className={`account-icon ${account.kind}`}><AccountIcon kind={account.kind} /></div><div className="account-line-name"><strong>{account.name}</strong><span>{account.kind === 'bank' ? account.bank_name || 'بانک' : account.kind === 'cash' ? 'نقدی' : formatGoldSot(account.balance_gold_sot)}</span></div><strong className="account-line-value">{account.kind === 'gold' ? moneyValue(goldValue(account)) : moneyValue(account.balance_toman)}</strong></div>; }
function EmptyState({ text, action, onClick }: { text: string; action?: string; onClick?: () => void }) { return <div className="empty-state"><div className="empty-icon"><CircleHelp size={22} /></div><p>{text}</p>{action && <button className="outline-btn" onClick={onClick}><Plus size={15} /> {action}</button>}</div>; }
function TransactionTable({ rows, onEdit, onDelete }: { rows: Transaction[]; onEdit: (t: Transaction) => void; onDelete: (t: Transaction) => void }) {
  if (!rows.length) return <EmptyState text="تراکنشی برای نمایش وجود ندارد." />;
  return <div className="table-wrap"><table><thead><tr><th>شرح</th><th>تاریخ</th><th>حساب</th><th>نوع</th><th>مبلغ</th><th>عملیات</th></tr></thead><tbody>{rows.map(t => <tr key={t.id}><td><div className="tx-title">{t.description || t.category || 'بدون شرح'}</div><small>{t.category}</small></td><td className="muted-cell">{t.jalali_date}</td><td>{t.account?.name || '—'}{t.kind === 'transfer' && <small className="table-sub"> ← {t.counter_account?.name || 'حساب مقصد'}</small>}</td><td><span className={`type-pill ${t.kind}`}>{t.kind === 'income' ? 'درآمد' : t.kind === 'expense' ? 'هزینه' : 'انتقال'}</span></td><td className={t.kind === 'income' ? 'positive' : t.kind === 'expense' ? 'negative' : ''}>{t.account?.kind === 'gold' || Number(t.gold_sot) > 0 ? <>{formatGoldSot(t.gold_sot)}<small className="table-sub">{formatMoney(t.amount_toman)} تومان</small></> : `${formatMoney(t.amount_toman)} تومان`}</td><td><div className="row-actions"><button className="icon-btn small" onClick={() => onEdit(t)} title="ویرایش"><Pencil size={15} /></button><button className="icon-btn small danger" onClick={() => onDelete(t)} title="حذف"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div>;
}
function SetupScreen() {
  return <div className="setup-screen"><div className="setup-card"><div className="brand-mark"><Wallet size={28} /></div><span className="eyebrow">راه‌اندازی حساب‌یار</span><h1>اتصال به Supabase هنوز انجام نشده</h1><p>برای اجرای برنامه، آدرس پروژه و کلید عمومی Supabase را در فایل <code>.env.local</code> قرار بده. راهنمای کامل در فایل README داخل بسته قرار دارد.</p><div className="setup-steps"><div><b>۱</b><span>ساخت پروژه Supabase</span></div><div><b>۲</b><span>اجرای فایل supabase/schema.sql</span></div><div><b>۳</b><span>تکمیل .env.local و اجرای برنامه</span></div></div><div className="setup-warning">کلید service_role را در برنامه یا GitHub قرار نده؛ فقط کلید anon/publishable مجاز است.</div></div></div>;
}
