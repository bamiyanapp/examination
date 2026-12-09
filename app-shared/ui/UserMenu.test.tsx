import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import UserMenu from "./UserMenu.tsx";

let fetchMock: Mock;

beforeEach(() => {
  fetchMock = vi.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe("UserMenu", () => {
  it("/_meを取得しユーザー名とアイコンを表示する", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ email: "taro@example.com", name: "山田太郎", picture: "https://example.com/avatar.png" }),
    });

    render(<UserMenu />);

    await waitFor(() => expect(screen.getByText("山田太郎")).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith("/_me");
    const image = screen.getByAltText("山田太郎");
    expect(image).toHaveAttribute("src", "https://example.com/avatar.png");
  });

  it("nameが無い場合はemailを表示し、pictureが無い場合はイニシャルを表示する", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ email: "taro@example.com", name: "", picture: "" }),
    });

    render(<UserMenu />);

    await waitFor(() => expect(screen.getByText("taro@example.com")).toBeInTheDocument());
    expect(screen.getByText("T")).toBeInTheDocument();
  });

  it("ログアウトへのリンクを表示する", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ email: "taro@example.com", name: "山田太郎", picture: "" }),
    });

    render(<UserMenu />);

    await waitFor(() => expect(screen.getByText("ログアウト")).toBeInTheDocument());
    expect(screen.getByText("ログアウト").closest("a")).toHaveAttribute("href", "/_logout");
  });

  it("未ログイン（403）の場合はログインへのリンクを表示する（examination#437）", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403 });

    render(<UserMenu />);

    await waitFor(() => expect(screen.getByText("ログイン")).toBeInTheDocument());
    expect(screen.getByText("ログイン").closest("a")).toHaveAttribute("href", expect.stringContaining("/_login?redirect="));
  });

  it("取得に失敗しても例外を投げない", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network error"));

    expect(() => render(<UserMenu />)).not.toThrow();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  });

  it("「このページを共有」メニュー項目を表示する（QR共有自体の挙動はShareButton.test.jsxで検証）", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ email: "taro@example.com", name: "山田太郎", picture: "" }),
    });

    render(<UserMenu />);

    await waitFor(() => expect(screen.getByText("このページを共有")).toBeInTheDocument());
  });

  it("共有ボタンを押すと、メニューが開いたままで、QRとURLコピーの画面が出る（iOSのフォーカス非移動を想定。examination#1047）", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ email: "taro@example.com", name: "山田太郎", picture: "" }) });
    render(<UserMenu />);
    await waitFor(() => expect(screen.getByText("山田太郎")).toBeInTheDocument());
    const toggle = screen.getByRole("button", { expanded: false });
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { expanded: true })).toBeInTheDocument();
    expect(screen.getByRole("list").style.display).toBe("block");
    fireEvent.click(screen.getByRole("button", { name: "このページを共有" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "URLをコピー" })).toBeInTheDocument();
    expect(screen.getByRole("list").style.display).toBe("block");
  });

  it("メニューの外側をタップすると、メニューが閉じる", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ email: "taro@example.com", name: "山田太郎", picture: "" }) });
    render(<UserMenu />);
    await waitFor(() => expect(screen.getByText("山田太郎")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    fireEvent.pointerDown(document.body);
    expect(screen.getByRole("list").style.display).toBe("");
  });

  it("未ログインでも、共有ボタンを出し、押すとQRとURLコピーの画面が出る（examination#1047）", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403 });
    render(<UserMenu />);
    await waitFor(() => expect(screen.getByText("ログイン")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "共有" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "URLをコピー" })).toBeInTheDocument();
  });
});
