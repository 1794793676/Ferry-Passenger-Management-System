export function query(params) {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== "" && v != null),
  );
  return q.size ? "?" + q : "";
}
export async function api(path, method = "GET", body) {
  if (import.meta.env?.MODE === "demo")
    return (await import("./demo.js")).demo(path, method, body);
  const token = sessionStorage.ferry;
  const response = await fetch("/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (response.status === 401) {
    delete sessionStorage.ferry;
    window.dispatchEvent(new Event("expired"));
  }
  if (!response.headers.get("content-type")?.includes("json"))
    throw Error("服务暂不可用，请检查后端连接");
  const result = await response.json();
  if (!response.ok || result.code !== 1) throw Error(result.msg || "请求失败");
  return result.data;
}
export async function download(path, name) {
  if (import.meta.env?.MODE === "demo") {
    if (name) throw Error("Excel 导出请使用本地联调版");
    window.print();
    return;
  }
  const r = await fetch("/api" + path, {
    headers: { Authorization: "Bearer " + sessionStorage.ferry },
  });
  if (!r.ok) throw Error("无法获取文件，请检查登录和数据范围");
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  if (name) a.download = name;
  else {
    a.target = "_blank";
    a.rel = "noopener";
  }
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
