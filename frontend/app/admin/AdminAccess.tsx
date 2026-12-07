"use client";

import { FormEvent, useEffect, useState } from "react";

type Account = { id: string; email: string; role: "owner" | "admin"; createdAt: string };
type Invite = { id: string; email: string; expiresAt: string; createdAt: string; expired: boolean };

async function adminRequest(path: string, init?: RequestInit) {
  const response = await fetch(`/api/admin/${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = response.status === 204 ? undefined : await response.json();
  if (!response.ok) throw new Error(result?.error || "Не удалось выполнить операцию");
  return result;
}

export function AdminAccess() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [isOwner, setIsOwner] = useState<boolean | null>(null);

  async function reload() {
    const session = await adminRequest("session");
    setIsOwner(session.role === "owner");
    if (session.role !== "owner") return;
    const [accountList, inviteList] = await Promise.all([
      adminRequest("accounts"),
      adminRequest("invites"),
    ]);
    setAccounts(accountList.items);
    setInvites(inviteList.items);
  }

  useEffect(() => {
    void reload().catch((error) => setMessage(error instanceof Error ? error.message : "Не удалось загрузить доступы"));
  }, []);

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setInviteUrl("");
    try {
      const invite = await adminRequest("invites", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      const panelPath = window.location.pathname.match(/^\/(a-[a-f0-9]{24,64})\//)?.[1];
      if (!panelPath) throw new Error("Не удалось определить адрес приглашения");
      setInviteUrl(`${window.location.origin}/${panelPath}/join#${invite.token}`);
      setEmail("");
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось создать приглашение");
    } finally {
      setBusy(false);
    }
  }

  async function revokeAccount(account: Account) {
    if (!window.confirm(`Удалить администратора ${account.email}? Его активные сеансы завершатся.`)) return;
    try {
      await adminRequest(`accounts/${encodeURIComponent(account.id)}`, { method: "DELETE" });
      setMessage(`Администратор ${account.email} удалён. Активные сеансы завершены.`);
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось отозвать доступ");
    }
  }

  async function revokeInvite(invite: Invite) {
    try {
      await adminRequest(`invites/${encodeURIComponent(invite.id)}`, { method: "DELETE" });
      setMessage(`Приглашение для ${invite.email} отозвано.`);
      setInviteUrl("");
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось отозвать приглашение");
    }
  }

  return (
    <main style={{ padding: 24, maxWidth: 900, margin: "0 auto" }}>
      {isOwner === false ? <><h1>Доступы</h1><p role="alert">Управлять доступами может только владелец сайта.</p></> : <>
      <h1>Доступ администраторов</h1>
      <p>Ссылка действует 24 часа. После регистрации администратор сохраняет доступ, пока владелец не удалит его.</p>
      <form onSubmit={createInvite} style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "24px 0" }}>
        <label style={{ flex: "1 1 280px" }}>
          Email нового администратора
          <input type="email" autoComplete="off" required value={email} onChange={(event) => setEmail(event.target.value)} style={{ display: "block", width: "100%", boxSizing: "border-box", padding: 10, marginTop: 6 }} />
        </label>
        <button type="submit" disabled={busy} style={{ alignSelf: "end", padding: "10px 16px" }}>
          {busy ? "Создаём…" : "Создать приглашение"}
        </button>
      </form>
      {inviteUrl && <section aria-label="Ссылка приглашения">
        <p>Скопируйте ссылку и передайте её администратору. Секрет приглашения хранится в её фрагменте и не отправляется серверу при открытии.</p>
        <input aria-label="Ссылка приглашения" readOnly value={inviteUrl} style={{ width: "100%", boxSizing: "border-box", padding: 10 }} />
        <button type="button" onClick={() => void navigator.clipboard.writeText(inviteUrl)}>Копировать ссылку</button>
      </section>}
      {message && <p role="status">{message}</p>}

      <h2>Пользователи</h2>
      <ul>{accounts.map((account) => <li key={account.id} style={{ padding: "8px 0" }}>
        {account.email} — {account.role === "owner" ? "владелец" : "администратор"}
        {account.role === "admin" && <button type="button" onClick={() => void revokeAccount(account)} style={{ marginLeft: 12 }}>Удалить администратора</button>}
      </li>)}</ul>

      <h2>Ожидающие приглашения</h2>
      {invites.length === 0 ? <p>Нет активных приглашений.</p> : <ul>{invites.map((invite) => <li key={invite.id} style={{ padding: "8px 0" }}>
        {invite.email} — {invite.expired ? "срок истёк" : "до"} {new Date(invite.expiresAt).toLocaleString("ru-RU")}
        <button type="button" onClick={() => void revokeInvite(invite)} style={{ marginLeft: 12 }}>Отменить приглашение</button>
      </li>)}</ul>}
      </>}
    </main>
  );
}
