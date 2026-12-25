import LegalLayout from '../../components/LegalLayout';

export const metadata = {
  title: 'Privacy Policy — The Running Account',
};

const h2 = { fontSize: 19, marginTop: 36, marginBottom: 12 };
const p = { margin: '0 0 14px' };
const ul = { margin: '0 0 14px', paddingLeft: 22 };
const li = { marginBottom: 6 };

export default function PrivacyPage() {
  return (
    <LegalLayout eyebrow="The Running Account" title="Privacy Policy" updated="December 25, 2026">
      <p style={p}>
        The Running Account ("the Service") is operated by Ali Shamsedine, an individual based in Lebanon
        ("we", "us"). This policy explains what information the Service collects, why, and how it's handled.
      </p>

      <h2 style={h2}>What we collect</h2>
      <ul style={ul}>
        <li style={li}><strong>Account information:</strong> the email address and password you sign up with. Your password is never seen or stored by our own code — it's handled entirely by our authentication provider, Supabase, which stores it hashed.</li>
        <li style={li}><strong>Ledger data you enter:</strong> income, expense, investment, sale, and debt entries — dates, amounts, categories, and any notes you write.</li>
        <li style={li}><strong>Customer records you create:</strong> name, phone number, and type, if you add customers for invoicing.</li>
        <li style={li}><strong>Account settings:</strong> your plan, role configuration, and similar preferences.</li>
      </ul>
      <h2 style={h2}>Site analytics</h2>
      <p style={p}>
        We use Vercel Web Analytics to count visits and see which pages people use, so we can improve the
        Service. It records the page you visit, the site that sent you, and your country, browser, operating
        system and device type. It does not use cookies, does not follow you across other websites, and does not
        store your IP address. Visitors are counted using a value derived from the request that is discarded
        after 24 hours, so we can't use it to tell who you are.
      </p>
      <p style={p}>
        We do not collect advertising identifiers or sell any data, and the analytics never see the entries,
        amounts or customer details you enter in your ledger.
      </p>

      <h2 style={h2}>How we use it</h2>
      <p style={p}>
        Your data is used solely to provide the Service to you: storing and displaying your ledger, generating
        invoices and reports, and enforcing access to your own account's data. We do not sell, rent, or share
        your data with advertisers or data brokers.
      </p>

      <h2 style={h2}>Who can see your data</h2>
      <p style={p}>
        Your entries are private to your account by default, enforced at the database level (Row Level Security),
        so other users of the Service cannot read your data. If you enable shared-login roles for your own account
        (e.g. to let staff add entries), people you share that access with can see what their role permits.
      </p>

      <h2 style={h2}>Where your data is stored</h2>
      <p style={p}>We rely on a small number of infrastructure providers to run the Service:</p>
      <ul style={ul}>
        <li style={li}><strong>Supabase</strong> — hosts our database and handles authentication.</li>
        <li style={li}><strong>Vercel</strong>: hosts and serves the web application, and provides the cookie-free visit counts described above.</li>
        <li style={li}><strong>Google Fonts</strong> — the page loads typefaces from Google's servers; as with any web font request, this can expose your IP address to Google as part of the standard request. No cookies are set by this.</li>
      </ul>
      <p style={p}>
        These providers act as data processors on our behalf — they store or transmit data to make the Service
        work, not for their own independent use.
      </p>

      <h2 style={h2}>Data retention</h2>
      <p style={p}>
        We keep your data for as long as your account is active. You can delete your account yourself at any
        time: open the menu in the app, choose <strong>Delete account</strong>, and confirm with your password.
        This removes your account and everything in it straight away, including entries, customers, debts,
        invoices, stock and goals. It can't be undone, so export a CSV first if you want a copy. On a shared
        login, only the Admin role can do this. You can also ask us to delete it for you (contact below).
      </p>

      <h2 style={h2}>Your rights</h2>
      <p style={p}>
        You can see, edit and export your data in the app at any time, and delete your account yourself as
        described above. You can also contact us to ask for a copy, a correction or deletion, and we'll respond
        within a reasonable time.
      </p>

      <h2 style={h2}>Children's privacy</h2>
      <p style={p}>
        The Service is a general bookkeeping tool and isn't directed at children. We don't knowingly collect
        information from children.
      </p>

      <h2 style={h2}>Changes to this policy</h2>
      <p style={p}>
        If this policy changes, for example because a new feature collects more data, we'll update this page
        and the date above.
      </p>

      <h2 style={h2}>Contact</h2>
      <p style={p}>
        Questions about this policy or your data: <a href="mailto:alishamsedine8@gmail.com" style={{ color: 'var(--gold)' }}>alishamsedine8@gmail.com</a>.
      </p>
    </LegalLayout>
  );
}
