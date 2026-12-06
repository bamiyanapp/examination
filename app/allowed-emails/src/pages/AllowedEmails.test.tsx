import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AllowedEmails from "./AllowedEmails.tsx";

// /_admin/emailsへの応答はテストごとにこのキューへ順番に積む。/_meはmeResponseで
// 個別に差し替える（マウント時に1回だけ呼ばれ、以後の/_admin/emailsへの呼び出しとは
// 独立しているため、専用の変数で管理する方がテストの見通しが良い）
let adminEmailsResponses: unknown[];
let meResponse: unknown;
let fetchMock: Mock;

beforeEach(() => {
  adminEmailsResponses = [];
  meResponse = { ok: false };
  fetchMock = vi.fn((url: string) => {
    if (url === "/_me") return Promise.resolve(meResponse);
    // 入出力履歴の欄（IoLogSection、examination#930）は、管理者でない（403）として、欄を出さない
    if (url === "/_voice-token") return Promise.resolve({ ok: true, json: async () => ({ token: "t" }) });
    if (url.includes("/io-log")) return Promise.resolve({ ok: false, status: 403, json: async () => ({ error: "forbidden" }) });
    return Promise.resolve(adminEmailsResponses.shift());
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe("AllowedEmails", () => {
  it("loads and renders the email list", async () => {
    adminEmailsResponses.push({
      ok: true,
      json: async () => ({ emails: [{ email: "a@example.com", addedBy: "seed" }] }),
    });

    render(<AllowedEmails />);

    await waitFor(() => {
      expect(screen.getByText(/a@example.com/)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith("/_admin/emails");
  });

  it("adds an email via the form", async () => {
    adminEmailsResponses.push(
      { ok: true, json: async () => ({ emails: [] }) },
      { ok: true, json: async () => ({ emails: [{ email: "new@example.com", addedBy: "me@example.com" }] }) }
    );

    render(<AllowedEmails />);
    await waitFor(() => expect(screen.queryByText(/読み込み中/)).not.toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText("追加するメールアドレス"), {
      target: { value: "new@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "追加" }));

    await waitFor(() => {
      expect(screen.getByText(/new@example.com/)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenLastCalledWith("/_admin/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", email: "new@example.com" }),
    });
  });

  it("shows the server error when adding an email already in another family (examination#243)", async () => {
    adminEmailsResponses.push(
      { ok: true, json: async () => ({ emails: [] }) },
      {
        ok: false,
        status: 400,
        json: async () => ({ error: "そのメールアドレスは既に何らかの家族に所属しています" }),
      }
    );

    render(<AllowedEmails />);
    await waitFor(() => expect(screen.queryByText(/読み込み中/)).not.toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText("追加するメールアドレス"), {
      target: { value: "other-family@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "追加" }));

    await waitFor(() => {
      expect(screen.getByText("そのメールアドレスは既に何らかの家族に所属しています")).toBeInTheDocument();
    });
  });

  it("removes another member's email via the button", async () => {
    meResponse = { ok: true, json: async () => ({ email: "me@example.com" }) };
    adminEmailsResponses.push(
      {
        ok: true,
        json: async () => ({
          emails: [
            { email: "a@example.com", addedBy: "seed" },
            { email: "me@example.com", addedBy: "seed" },
          ],
        }),
      },
      { ok: true, json: async () => ({ emails: [{ email: "me@example.com", addedBy: "seed" }] }) }
    );

    render(<AllowedEmails />);
    await waitFor(() => screen.getByText(/a@example.com/));

    fireEvent.click(screen.getByRole("button", { name: "削除" }));

    await waitFor(() => {
      expect(screen.queryByText(/a@example.com/)).not.toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenLastCalledWith("/_admin/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "remove", email: "a@example.com" }),
    });
  });

  it("shows an error message when loading fails", async () => {
    adminEmailsResponses.push({ ok: false, status: 403 });

    render(<AllowedEmails />);

    await waitFor(() => {
      expect(screen.getByText("読み込みに失敗しました（403）")).toBeInTheDocument();
    });
  });

  describe("自分自身の退会（examination#284）", () => {
    it("disables the self-delete button when other members remain", async () => {
      meResponse = { ok: true, json: async () => ({ email: "me@example.com" }) };
      adminEmailsResponses.push({
        ok: true,
        json: async () => ({
          emails: [
            { email: "me@example.com", addedBy: "seed" },
            { email: "other@example.com", addedBy: "seed" },
          ],
        }),
      });

      render(<AllowedEmails />);
      await waitFor(() => screen.getByText(/me@example.com/));

      const selfDeleteButton = screen.getByRole("button", { name: "退会して家族データを削除する" });
      expect(selfDeleteButton).toBeDisabled();
    });

    it("shows a warning confirm and, once accepted, removes the last member and signs out (examination#284)", async () => {
      meResponse = { ok: true, json: async () => ({ email: "me@example.com" }) };
      adminEmailsResponses.push(
        { ok: true, json: async () => ({ emails: [{ email: "me@example.com", addedBy: "seed" }] }) },
        { ok: true, json: async () => ({ emails: [], familyDeleted: true }) }
      );
      const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
      delete (window as unknown as { location?: unknown }).location;
      (window as unknown as { location: { href: string } }).location = { href: "" };

      render(<AllowedEmails />);
      await waitFor(() => screen.getByText(/me@example.com/));

      const selfDeleteButton = screen.getByRole("button", { name: "退会して家族データを削除する" });
      expect(selfDeleteButton).not.toBeDisabled();
      fireEvent.click(selfDeleteButton);

      expect(confirmSpy).toHaveBeenCalled();
      await waitFor(() => {
        expect(window.location.href).toBe("/_logout");
      });
      expect(fetchMock).toHaveBeenLastCalledWith("/_admin/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", email: "me@example.com" }),
      });
    });

    it("does not call the API when the warning confirm is dismissed", async () => {
      meResponse = { ok: true, json: async () => ({ email: "me@example.com" }) };
      adminEmailsResponses.push({
        ok: true,
        json: async () => ({ emails: [{ email: "me@example.com", addedBy: "seed" }] }),
      });
      vi.spyOn(window, "confirm").mockReturnValue(false);

      render(<AllowedEmails />);
      await waitFor(() => screen.getByText(/me@example.com/));

      fireEvent.click(screen.getByRole("button", { name: "退会して家族データを削除する" }));

      // 初期読み込み(/_admin/emails・/_me)のみ。入出力履歴の欄（トークン発行・履歴取得）の呼び出しは、数えない
      const urls = fetchMock.mock.calls.map((call) => call[0] as string).filter((url) => url === "/_me" || url.startsWith("/_admin/emails"));
      expect(urls).toHaveLength(2);
    });
  });
});
