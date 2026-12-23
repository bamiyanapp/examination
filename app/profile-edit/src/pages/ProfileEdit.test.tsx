import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ProfileEdit from "./ProfileEdit.tsx";

let fetchMock: Mock;

beforeEach(() => {
  fetchMock = vi.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

function mockTokenAndProfile(profile: unknown) {
  fetchMock
    .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "voice-token" }) })
    .mockResolvedValueOnce({ ok: true, json: async () => profile });
}

describe("ProfileEdit", () => {
  it("issues a token and loads the saved profile on mount", async () => {
    mockTokenAndProfile({
      situation: "就職の面接",
      schoolCharacteristics: "自由な校風",
      otherContext: "共働き家庭",
      childName: "山田太郎",
      fatherName: "山田一郎",
      motherName: "山田花子",
    });

    render(<ProfileEdit />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("就職の面接")).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue("自由な校風")).toBeInTheDocument();
    expect(screen.getByDisplayValue("共働き家庭")).toBeInTheDocument();
    expect(screen.getByDisplayValue("山田太郎")).toBeInTheDocument();
    expect(screen.getByDisplayValue("山田一郎")).toBeInTheDocument();
    expect(screen.getByDisplayValue("山田花子")).toBeInTheDocument();

    expect(fetchMock).toHaveBeenNthCalledWith(1, "/_voice-token", { method: "POST" });
    const secondCall = fetchMock.mock.calls[1] as unknown as [string, { headers: { Authorization: string } }];
    expect(secondCall[0]).toBe("https://0yqos9utye.execute-api.us-east-1.amazonaws.com/family-profile");
    expect(secondCall[1].headers.Authorization).toBe("Bearer voice-token");
  });

  it("saves edited values via POST and shows a confirmation message", async () => {
    mockTokenAndProfile({ situation: "", schoolCharacteristics: "", otherContext: "" });
    render(<ProfileEdit />);
    await waitFor(() => screen.getByRole("button", { name: "保存する" }));

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ situation: "就職の面接", schoolCharacteristics: "自由な校風", otherContext: "共働き家庭" }),
    });

    fireEvent.change(screen.getByPlaceholderText(/例: 小学校受験の面接/), {
      target: { value: "就職の面接" },
    });
    fireEvent.change(screen.getByPlaceholderText("例: 自由な校風で、生徒の主体性を重視する"), {
      target: { value: "自由な校風" },
    });
    fireEvent.change(screen.getByPlaceholderText("例: 志望先の特色欄では書ききれない、家族構成や志望動機の背景など"), {
      target: { value: "共働き家庭" },
    });
    fireEvent.change(screen.getByPlaceholderText("例: 山田太郎"), { target: { value: "山田太郎" } });
    fireEvent.change(screen.getByPlaceholderText("例: 山田一郎"), { target: { value: "山田一郎" } });
    fireEvent.change(screen.getByPlaceholderText("例: 山田花子"), { target: { value: "山田花子" } });
    fireEvent.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => expect(screen.getByText("保存しました。")).toBeInTheDocument());

    const saveCall = fetchMock.mock.calls[2] as unknown as [string, { method: string; body: string }];
    expect(saveCall[0]).toBe("https://0yqos9utye.execute-api.us-east-1.amazonaws.com/family-profile");
    expect(saveCall[1].method).toBe("POST");
    expect(JSON.parse(saveCall[1].body)).toEqual({
      situation: "就職の面接",
      schoolCharacteristics: "自由な校風",
      otherContext: "共働き家庭",
      childName: "山田太郎",
      fatherName: "山田一郎",
      motherName: "山田花子",
    });
  });

  it("shows an error message when token issuance fails", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: "アクセスが許可されていません" }) });

    render(<ProfileEdit />);

    await waitFor(() => {
      expect(screen.getByText("アクセスが許可されていません")).toBeInTheDocument();
    });
  });

  it("shows an error message when fetching the profile fails", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "voice-token" }) })
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ error: "サーバーエラー" }) });

    render(<ProfileEdit />);

    await waitFor(() => {
      expect(screen.getByText("サーバーエラー")).toBeInTheDocument();
    });
  });

  it("resizes the schoolCharacteristics textarea to fit its content on input (examination#194)", async () => {
    mockTokenAndProfile({ situation: "", schoolCharacteristics: "", otherContext: "" });
    render(<ProfileEdit />);
    const textarea = await screen.findByPlaceholderText("例: 自由な校風で、生徒の主体性を重視する");
    Object.defineProperty(textarea, "scrollHeight", { configurable: true, value: 120 });

    fireEvent.input(textarea, { target: { value: "1行目\n2行目\n3行目" } });

    expect(textarea.style.height).toBe("120px");
  });

  it("resizes the otherContext textarea to fit its content on input (examination#194)", async () => {
    mockTokenAndProfile({ situation: "", schoolCharacteristics: "", otherContext: "" });
    render(<ProfileEdit />);
    const textarea = await screen.findByPlaceholderText("例: 志望先の特色欄では書ききれない、家族構成や志望動機の背景など");
    Object.defineProperty(textarea, "scrollHeight", { configurable: true, value: 150 });

    fireEvent.input(textarea, { target: { value: "1行目\n2行目\n3行目\n4行目" } });

    expect(textarea.style.height).toBe("150px");
  });

  it("ラベルと入力欄が、htmlForで関連付いている（ラベルでの取得・タップでのフォーカス。examination#696）", async () => {
    mockTokenAndProfile({ situation: "就職の面接", schoolCharacteristics: "", otherContext: "" });
    render(<ProfileEdit />);
    for (const label of ["本人（子ども）の氏名（任意）:", "父の氏名（任意）:", "母の氏名（任意）:", "シチュエーション:", "志望先の特色（任意）:", "その他前提情報（任意）:"]) {
      expect(await screen.findByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("シチュエーション:")).toHaveValue("就職の面接");
  });

  describe("候補の学校から下書きを作る（examination#1373）", () => {
    const SCHOOLS_URL = "https://0yqos9utye.execute-api.us-east-1.amazonaws.com/schools";
    const schoolsResponse = {
      ok: true,
      json: async () => ({
        schools: [
          { id: "a", name: "架空A小学校", summary: "探究を重視する", isCandidate: true },
          { id: "b", name: "架空B小学校", summary: "規律を重視する", isCandidate: false },
          { id: "c", name: "架空C小学校", summary: null, isCandidate: true },
          { id: "d", name: "架空D小学校", summary: "国際教育に力を入れる", isCandidate: true },
        ],
      }),
    };

    async function openForm(profile: unknown) {
      mockTokenAndProfile(profile);
      render(<ProfileEdit />);
      await waitFor(() => screen.getByRole("button", { name: "候補の学校から下書きを作る" }));
    }

    it("候補の学校（要約があるもの）だけで下書きを作り、確認してから追記する。自動では保存しない", async () => {
      await openForm({ situation: "", schoolCharacteristics: "既存の特色", otherContext: "" });
      fetchMock.mockResolvedValueOnce(schoolsResponse);

      fireEvent.click(screen.getByRole("button", { name: "候補の学校から下書きを作る" }));
      await waitFor(() => expect(screen.getByText(/架空A小学校: 探究を重視する/)).toBeInTheDocument());
      expect(screen.getByText(/架空D小学校: 国際教育に力を入れる/)).toBeInTheDocument();
      expect(screen.queryByText(/架空B小学校/)).not.toBeInTheDocument();
      expect(screen.queryByText(/架空C小学校/)).not.toBeInTheDocument();
      const call = fetchMock.mock.calls[2] as unknown as [string, { headers: { Authorization: string } }];
      expect(call[0]).toBe(SCHOOLS_URL);
      expect(call[1].headers.Authorization).toBe("Bearer voice-token");
      // 下書きを出しただけでは、入力欄も保存も変わらない
      expect(screen.getByDisplayValue("既存の特色")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(3);

      fireEvent.click(screen.getByRole("button", { name: "追記する" }));
      const field = screen.getByPlaceholderText("例: 自由な校風で、生徒の主体性を重視する") as HTMLTextAreaElement;
      expect(field.value).toBe("既存の特色\n架空A小学校: 探究を重視する\n架空D小学校: 国際教育に力を入れる");
      expect(screen.getByText(/「保存する」を押してください/)).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it("入力欄が空のときは、そのまま下書きを入れる", async () => {
      await openForm({ situation: "", schoolCharacteristics: "", otherContext: "" });
      fetchMock.mockResolvedValueOnce(schoolsResponse);
      fireEvent.click(screen.getByRole("button", { name: "候補の学校から下書きを作る" }));
      await waitFor(() => screen.getByRole("button", { name: "追記する" }));
      fireEvent.click(screen.getByRole("button", { name: "追記する" }));
      const field = screen.getByPlaceholderText("例: 自由な校風で、生徒の主体性を重視する") as HTMLTextAreaElement;
      expect(field.value.startsWith("架空A小学校: 探究を重視する")).toBe(true);
    });

    it("「閉じる」で下書きを捨てられ、入力欄は変わらない", async () => {
      await openForm({ situation: "", schoolCharacteristics: "既存", otherContext: "" });
      fetchMock.mockResolvedValueOnce(schoolsResponse);
      fireEvent.click(screen.getByRole("button", { name: "候補の学校から下書きを作る" }));
      await waitFor(() => screen.getByRole("button", { name: "閉じる" }));
      fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
      expect(screen.queryByText(/架空A小学校/)).not.toBeInTheDocument();
      expect(screen.getByDisplayValue("既存")).toBeInTheDocument();
    });

    it("候補が無いときは、案内を出し、入力欄を変えない", async () => {
      await openForm({ situation: "", schoolCharacteristics: "既存", otherContext: "" });
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ schools: [{ id: "b", name: "架空B小学校", summary: "x", isCandidate: false }] }) });
      fireEvent.click(screen.getByRole("button", { name: "候補の学校から下書きを作る" }));
      await waitFor(() => expect(screen.getByText(/候補の学校がありません/)).toBeInTheDocument());
      expect(screen.queryByRole("button", { name: "追記する" })).not.toBeInTheDocument();
      expect(screen.getByDisplayValue("既存")).toBeInTheDocument();
    });

    it("取得に失敗したときは、理由を出し、入力欄を変えない", async () => {
      await openForm({ situation: "", schoolCharacteristics: "既存", otherContext: "" });
      fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
      fireEvent.click(screen.getByRole("button", { name: "候補の学校から下書きを作る" }));
      await waitFor(() => expect(screen.getByText(/学校情報の取得に失敗しました（500）/)).toBeInTheDocument());
      expect(screen.getByDisplayValue("既存")).toBeInTheDocument();
    });

    it("候補が4校以上あっても、下書きは3校までにする", async () => {
      await openForm({ situation: "", schoolCharacteristics: "", otherContext: "" });
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          schools: ["1", "2", "3", "4"].map((n) => ({ id: n, name: `架空${n}小学校`, summary: `要約${n}`, isCandidate: true })),
        }),
      });
      fireEvent.click(screen.getByRole("button", { name: "候補の学校から下書きを作る" }));
      await waitFor(() => screen.getByRole("button", { name: "追記する" }));
      expect(screen.getByText(/架空3小学校/)).toBeInTheDocument();
      expect(screen.queryByText(/架空4小学校/)).not.toBeInTheDocument();
    });
  });
});
