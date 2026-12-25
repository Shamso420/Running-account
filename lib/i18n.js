'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

// English and Arabic text for the public pages, sign-in, the menus and the
// dashboard overview. Deeper screens still fall back to the English text.
const STRINGS = {
  en: {
    'lang.switch': 'العربية',
    'nav.how': 'How it works',
    'nav.features': 'Features',
    'nav.login': 'Log in',
    'cta.login': 'Log in',
    'cta.signup': 'Create a free account',
    'cta.whatsapp': 'Message us on WhatsApp',

    'hero.eyebrow': 'For shops and small businesses in Lebanon',
    'hero.line1': 'Know who owes you,',
    'hero.line2': 'and get paid sooner.',
    'hero.sub': 'Whatever you sell, track customer debts, sales, stock and invoices in LBP and USD, from one place. Send a payment reminder on WhatsApp in one tap, and let your staff log sales without seeing your profits.',
    'demo.title': 'Who owes the shop',
    'demo.total': 'Still to collect',
    'demo.row1': 'Hassan, groceries on credit',
    'demo.row2': 'Rami, sofa order (half paid)',
    'demo.row3': 'Nour, monthly cleaning service',
    'demo.row4': 'Karim, phone charger',
    'demo.overdue': 'Overdue',
    'demo.partial': 'Partial',
    'demo.due': 'Due',

    'ticker.1': 'Rami paid $150 of $300',
    'ticker.2': 'Invoice sent to Hassan',
    'ticker.3': '2 debts are overdue',
    'ticker.4': 'Stock updated after a sale',
    'ticker.5': 'Staff added 14 sales today',

    'why.label': 'Why businesses use it',
    'why.title': 'Stop chasing money from a notebook.',
    'why.body': 'Most shops keep debts on paper or in their head, and money slips away. The Running Account keeps every sale and every debt in one list, shows you who is late, and helps you ask for the money without an awkward conversation.',

    'feat.label': 'What you get',
    'feat.title': 'Built for the way a small business works',
    'feat.debts.k': 'Customer debts',
    'feat.debts.d': 'See who owes what, how long it has been, and send a WhatsApp reminder.',
    'feat.invoices.k': 'Invoices',
    'feat.invoices.d': 'Print a clean invoice with your business name for any sale.',
    'feat.staff.k': 'Staff logins',
    'feat.staff.d': 'Your team adds sales. Only you see profits and reports.',
    'feat.stock.k': 'Stock',
    'feat.stock.d': 'Know what is on the shelf and what is running low. Devices can carry a serial or IMEI number.',

    'how.label': 'How it works',
    'how.title': 'Set up in a few minutes',
    'how.1.t': 'Add your customers',
    'how.1.d': 'Name and phone number. That is all you need to start.',
    'how.2.t': 'Log sales and debts',
    'how.2.d': 'Enter the amount in LBP or USD. Partial payments are tracked for you.',
    'how.3.t': 'Collect what you are owed',
    'how.3.d': 'Check the overdue list each morning and send reminders from your phone.',

    'band.title': 'Try it with your own business.',
    'band.sub': 'Free to start. Your data stays private to your account.',

    'footer.prices': 'Amounts in LBP and USD',
    'footer.privacy': 'Privacy',
    'footer.terms': 'Terms',
    'footer.cookies': 'Cookies',

    'login.tab.login': 'Log in',
    'login.tab.signup': 'Sign up',
    'login.username': 'Username',
    'login.username.hint': '(optional, shown instead of your email)',
    'login.email': 'Email',
    'login.password': 'Password',
    'login.wait': 'Please wait…',
    'login.submit.signup': 'Create account',
    'login.submit.login': 'Log in',
    'login.forgot': 'Forgot your password?',
    'login.reset.title': 'Reset your password',
    'login.reset.sub': 'Enter the email you signed up with and we will send you a link to set a new password.',
    'login.reset.submit': 'Send reset link',
    'login.reset.sent': 'If that email has an account, a reset link is on its way. Check your inbox and spam folder.',
    'login.reset.back': 'Back to log in',
    'login.created': 'Account created. Check your email to confirm it, then log in below.',
    'login.footnote': 'Your password is checked by Supabase and is never stored in this app.',

    'reset.title': 'Choose a new password',
    'reset.new': 'New password',
    'reset.confirm': 'Confirm new password',
    'reset.submit': 'Save new password',
    'reset.mismatch': 'The two passwords do not match.',
    'reset.done': 'Your password has been changed. Taking you to your dashboard…',
    'reset.waiting': 'Checking your reset link…',
    'reset.invalid': 'This reset link has expired or was already used. Ask for a new one from the login page.',

    'tab.add': 'Add entry',
    'tab.ledger': 'Ledger',
    'tab.dashboard': 'Dashboard',
    'tab.daily': 'Report',
    'tab.monthly': 'Monthly',
    'tab.goals': 'Goals',
    'tab.costs': 'Costs',
    'tab.wages': 'Wages',
    'tab.debts': 'Debts',
    'tab.partnerDebts': 'Partner Debts',
    'tab.inventory': 'Inventory',
    'tab.journal': 'Journal',
    'tab.accounts': 'Accounts',
    'tab.staff': 'Staff and branches',
    'rail.reports': 'Reports',
    'rail.money': 'Money',
    'rail.export': 'Export CSV',
    'rail.setUsername': 'Set username',
    'rail.changeUsername': 'Change username',
    'rail.admin': 'Admin view',
    'rail.switchRole': 'Switch role',
    'rail.signOut': 'Sign out',
    'rail.collapse': 'Collapse menu',
    'rail.expand': 'Keep menu open',
    'rail.plan': 'plan',
    'rail.deleteAccount': 'Delete account',

    'del.title': 'Delete your account',
    'del.body': 'This removes your sign-in. A business you own alone is deleted with everything in it: entries, customers, debts, invoices, stock and goals. In businesses you only work in, the records you entered stay. It cannot be undone. Export a CSV first if you want a copy.',
    'del.shared': 'Anyone else who signs in to this account, such as staff, will lose access too.',
    'del.password': 'Your password',
    'del.type': 'Type DELETE to confirm',
    'del.confirmWord': 'DELETE',
    'del.submit': 'Delete my account',
    'del.cancel': 'Cancel',
    'del.working': 'Deleting…',
    'del.wrongPassword': 'That password is not right.',
    'del.adminPin': 'Admin PIN',
    'del.wrongPin': 'That is not the Admin PIN. Only the Admin can delete this account.',
    'del.sharedOwner': 'You are the only owner of a business that has other people in it. Open Staff and branches to make someone else owner, or delete that business, first.',
    'del.notReady': 'Account deletion is not switched on yet. Please contact us and we will delete it for you.',

    'dash.title': 'Dashboard',
    'dash.sub': 'A clear view of where your money moves.',
    'dash.allTime': 'All time',
    'dash.export': 'Export',
    'dash.income': 'Income',
    'dash.expenses': 'Expenses',
    'dash.invested': 'Invested',
    'dash.saleProfit': 'Sale profit',
    'dash.debtNet': 'Debt (net)',
    'dash.net': 'Net position',
    'dash.cashflows': 'Cash flows',
    'dash.topCats': 'Top categories',
    'dash.lastTx': 'Last transactions',
    'dash.viewAll': 'View all',
    'dash.action': 'Action required',
    'dash.caughtUp': 'Nothing overdue. You are all caught up.',
    'dash.overdue': 'Overdue',
    'dash.netOverTime': 'Net position over time',
    'dash.invByCat': 'Investments by category',
    'dash.incVsExp': 'Income vs. expenses trend',
    'dash.empty': 'Nothing here yet.',
    'dash.expense': 'Expense',
    'dash.investment': 'Investment',

    'debt.whatsapp': 'WhatsApp',
    'debt.whatsapp.title': 'Send this customer a payment reminder on WhatsApp',
    'debt.reminder': 'Hi {name}, this is a friendly reminder that your balance with us is {usd} ({lbp}). Thank you!',
    'debt.reminder.noname': 'Hi, this is a friendly reminder that your balance with us is {usd} ({lbp}). Thank you!',
  },
  ar: {
    'lang.switch': 'English',
    'nav.how': 'كيف يعمل',
    'nav.features': 'المزايا',
    'nav.login': 'تسجيل الدخول',
    'cta.login': 'تسجيل الدخول',
    'cta.signup': 'أنشئ حسابًا مجانيًا',
    'cta.whatsapp': 'راسلنا على واتساب',

    'hero.eyebrow': 'للمحلات والأعمال الصغيرة في لبنان',
    'hero.line1': 'اعرف مين عليه دين،',
    'hero.line2': 'وحصّل مصاريك أسرع.',
    'hero.sub': 'شو ما كنت تبيع، تابع ديون الزبائن والمبيعات والمخزون والفواتير بالليرة والدولار من مكان واحد. ابعت تذكير بالدفع على واتساب بكبسة وحدة، وخلّي الموظفين يسجلوا المبيعات بدون ما يشوفوا أرباحك.',
    'demo.title': 'مين عليه للمحل',
    'demo.total': 'باقي للتحصيل',
    'demo.row1': 'حسن، أغراض سمانة بالدين',
    'demo.row2': 'رامي، طلبية كنباية (دفع النص)',
    'demo.row3': 'نور، خدمة تنظيف شهرية',
    'demo.row4': 'كريم، شاحن تلفون',
    'demo.overdue': 'متأخر',
    'demo.partial': 'جزئي',
    'demo.due': 'مستحق',

    'ticker.1': 'رامي دفع ١٥٠$ من ٣٠٠$',
    'ticker.2': 'انبعتت فاتورة لحسن',
    'ticker.3': 'في دينين متأخرين',
    'ticker.4': 'المخزون تحدّث بعد البيعة',
    'ticker.5': 'الموظفين سجلوا ١٤ بيعة اليوم',

    'why.label': 'ليش الأعمال بتستعمله',
    'why.title': 'بطّل تلاحق مصاريك من دفتر.',
    'why.body': 'أغلب المحلات بتسجل الديون على ورق أو بتحفظها براسها، والمصاري بتضيع. The Running Account بيجمع كل بيعة وكل دين بلائحة وحدة، بيوريك مين متأخر، وبيساعدك تطالب بمصاريك بدون إحراج.',

    'feat.label': 'شو بتاخد',
    'feat.title': 'معمول على قياس شغل الأعمال الصغيرة',
    'feat.debts.k': 'ديون الزبائن',
    'feat.debts.d': 'شوف مين عليه قديش ومن أيمتى، وابعتله تذكير على واتساب.',
    'feat.invoices.k': 'الفواتير',
    'feat.invoices.d': 'اطبع فاتورة مرتبة باسم شغلك لأي بيعة.',
    'feat.staff.k': 'حسابات للموظفين',
    'feat.staff.d': 'فريقك بيسجل المبيعات، وانت وحدك بتشوف الأرباح والتقارير.',
    'feat.stock.k': 'المخزون',
    'feat.stock.d': 'اعرف شو في عالرف وشو قرب يخلص. والأجهزة فيك تسجلها برقم تسلسلي أو IMEI.',

    'how.label': 'كيف يعمل',
    'how.title': 'بتجهزه بدقائق',
    'how.1.t': 'زيد زبائنك',
    'how.1.d': 'الاسم ورقم التلفون، وهيك بتبلش.',
    'how.2.t': 'سجّل المبيعات والديون',
    'how.2.d': 'حط المبلغ بالليرة أو بالدولار، والدفعات الجزئية بتنحسب لحالها.',
    'how.3.t': 'حصّل اللي إلك',
    'how.3.d': 'شوف لائحة المتأخرين كل صبح وابعت التذكيرات من تلفونك.',

    'band.title': 'جرّبه على شغلك.',
    'band.sub': 'مجاني للبداية. معلوماتك بتضل خاصة بحسابك.',

    'footer.prices': 'المبالغ بالليرة والدولار',
    'footer.privacy': 'الخصوصية',
    'footer.terms': 'الشروط',
    'footer.cookies': 'ملفات تعريف الارتباط',

    'login.tab.login': 'تسجيل الدخول',
    'login.tab.signup': 'حساب جديد',
    'login.username': 'اسم المستخدم',
    'login.username.hint': '(اختياري، بيظهر بدل الإيميل)',
    'login.email': 'البريد الإلكتروني',
    'login.password': 'كلمة السر',
    'login.wait': 'لحظة…',
    'login.submit.signup': 'إنشاء الحساب',
    'login.submit.login': 'دخول',
    'login.forgot': 'نسيت كلمة السر؟',
    'login.reset.title': 'استرجاع كلمة السر',
    'login.reset.sub': 'اكتب الإيميل اللي سجلت فيه ومنبعتلك رابط لتختار كلمة سر جديدة.',
    'login.reset.submit': 'ابعت الرابط',
    'login.reset.sent': 'إذا في حساب على هالإيميل، الرابط بالطريق. شيّك على البريد الوارد والسبام.',
    'login.reset.back': 'رجوع لتسجيل الدخول',
    'login.created': 'انعمل الحساب. أكّد الإيميل وبعدين سجّل دخول من هون.',
    'login.footnote': 'Supabase هو اللي بيتحقق من كلمة السر، وما بتنحفظ أبدًا بهالتطبيق.',

    'reset.title': 'اختار كلمة سر جديدة',
    'reset.new': 'كلمة السر الجديدة',
    'reset.confirm': 'أكّد كلمة السر',
    'reset.submit': 'احفظ كلمة السر',
    'reset.mismatch': 'كلمتين السر مش متطابقين.',
    'reset.done': 'تغيّرت كلمة السر. عم ناخدك على الحساب…',
    'reset.waiting': 'عم نتحقق من الرابط…',
    'reset.invalid': 'الرابط منتهي أو انستعمل قبل. اطلب رابط جديد من صفحة الدخول.',

    'tab.add': 'إضافة قيد',
    'tab.ledger': 'الدفتر',
    'tab.dashboard': 'لوحة التحكم',
    'tab.daily': 'التقرير',
    'tab.monthly': 'شهري',
    'tab.goals': 'الأهداف',
    'tab.costs': 'المصاريف الثابتة',
    'tab.wages': 'الرواتب',
    'tab.debts': 'الديون',
    'tab.partnerDebts': 'ديون الشركاء',
    'tab.inventory': 'المخزون',
    'tab.journal': 'اليومية',
    'tab.accounts': 'الحسابات',
    'tab.staff': 'الموظفين والفروع',
    'rail.reports': 'التقارير',
    'rail.money': 'المال',
    'rail.export': 'تصدير CSV',
    'rail.setUsername': 'اختار اسم مستخدم',
    'rail.changeUsername': 'غيّر اسم المستخدم',
    'rail.admin': 'لوحة الإدارة',
    'rail.switchRole': 'بدّل الدور',
    'rail.signOut': 'تسجيل الخروج',
    'rail.collapse': 'صغّر القائمة',
    'rail.expand': 'خلّي القائمة مفتوحة',
    'rail.plan': 'خطة',
    'rail.deleteAccount': 'حذف الحساب',

    'del.title': 'حذف حسابك',
    'del.body': 'هيدا بيمحي حسابك. أي شغل إنت مالكه لوحدك بينمحى مع كل شي فيه: القيود والزبائن والديون والفواتير والمخزون والأهداف. بالأشغال يلي بتشتغل فيها بس، القيود يلي سجّلتها بتضل. ما فيك ترجعه. إذا بدك نسخة، صدّر CSV قبل.',
    'del.shared': 'أي حدا تاني بيفوت على هالحساب، متل الموظفين، رح يخسر الدخول كمان.',
    'del.password': 'كلمة السر',
    'del.type': 'اكتب DELETE للتأكيد',
    'del.confirmWord': 'DELETE',
    'del.submit': 'احذف حسابي',
    'del.cancel': 'إلغاء',
    'del.working': 'عم ينحذف…',
    'del.wrongPassword': 'كلمة السر مش صحيحة.',
    'del.adminPin': 'رمز الأدمن (PIN)',
    'del.wrongPin': 'هيدا مش رمز الأدمن. بس الأدمن فيه يحذف الحساب.',
    'del.sharedOwner': 'إنت المالك الوحيد لشغل في ناس تانيين. روح على الموظفين والفروع وخلّي حدا تاني مالك، أو احذف هالشغل، قبل.',
    'del.notReady': 'حذف الحساب مش مفعّل بعد. تواصل معنا ومنحذفه عنك.',

    'dash.title': 'لوحة التحكم',
    'dash.sub': 'صورة واضحة لحركة مصاريك.',
    'dash.allTime': 'كل الفترات',
    'dash.export': 'تصدير',
    'dash.income': 'المدخول',
    'dash.expenses': 'المصاريف',
    'dash.invested': 'الاستثمار',
    'dash.saleProfit': 'ربح المبيعات',
    'dash.debtNet': 'صافي الديون',
    'dash.net': 'الصافي',
    'dash.cashflows': 'حركة المال',
    'dash.topCats': 'أكثر الفئات',
    'dash.lastTx': 'آخر العمليات',
    'dash.viewAll': 'عرض الكل',
    'dash.action': 'بحاجة لمتابعة',
    'dash.caughtUp': 'ما في شي متأخر. كل شي ماشي.',
    'dash.overdue': 'متأخر',
    'dash.netOverTime': 'الصافي مع الوقت',
    'dash.invByCat': 'الاستثمار حسب الفئة',
    'dash.incVsExp': 'المدخول مقابل المصاريف',
    'dash.empty': 'ما في شي بعد.',
    'dash.expense': 'مصروف',
    'dash.investment': 'استثمار',

    'debt.whatsapp': 'واتساب',
    'debt.whatsapp.title': 'ابعت للزبون تذكير بالدفع على واتساب',
    'debt.reminder': 'مرحبا {name}، تذكير لطيف إنو الرصيد المستحق عليك عنا هو {usd} ({lbp}). شكرًا!',
    'debt.reminder.noname': 'مرحبا، تذكير لطيف إنو الرصيد المستحق عليك عنا هو {usd} ({lbp}). شكرًا!',
  },
};

const LangContext = createContext({ lang: 'en', setLang: () => {}, t: (k) => STRINGS.en[k] || k });

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState('en');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('ra-lang');
      if (saved === 'ar' || saved === 'en') setLangState(saved);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const setLang = useCallback((next) => {
    setLangState(next);
    try { window.localStorage.setItem('ra-lang', next); } catch {}
  }, []);

  const t = useCallback((key, vars) => {
    let s = STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
    if (vars) Object.entries(vars).forEach(([k, v]) => { s = s.split(`{${k}}`).join(String(v)); });
    return s;
  }, [lang]);

  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

export function LanguageToggle({ style }) {
  const { lang, setLang, t } = useLang();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      lang={lang === 'ar' ? 'en' : 'ar'}
      className="lang-switch"
      style={{
        background: 'none', border: 'none', padding: '4px 2px', color: 'var(--ink)', opacity: 0.85,
        display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 500, cursor: 'pointer', ...style,
      }}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z" />
      </svg>
      <span>{t('lang.switch')}</span>
    </button>
  );
}
