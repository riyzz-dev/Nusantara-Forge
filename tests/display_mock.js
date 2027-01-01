
function simulateForgeDisplay() {
  const previous = window.__TAURI_INTERNALS__.invoke;
  window.forgeJobs = [];
  window.inputs = [];
  window.scrcpyCalls = [];
  window.__TAURI_INTERNALS__.invoke = async (c, x) => {
    if (c === "execute" && x.name === "scrcpy") scrcpyCalls.push(x);
    if (c === "forge_catalog") {
      const icon = document.createElement("canvas");
      icon.width = icon.height = 4;
      icon.getContext("2d").fillStyle = "#22a59c";
      icon.getContext("2d").fillRect(0, 0, 4, 4);
      return [
        ["Setelan", "com.android.settings"],
        ["Coba Chat", "org.example.chat"],
        ["TikTok", "com.zhiliaoapp.musically"],
      ]
        .map(([label, id]) =>
          JSON.stringify({ id, label, icon: icon.toDataURL().split(",")[1] }),
        )
        .join("\n");
    }
    if (c === "forge_start")
      return new Promise((ok, bad) => forgeJobs.push({ ...x, ok, bad }));
    if (c === "forge_poll") {
      const job = forgeJobs.find((a) => a.token === x.token);
      if (!job) throw Error("Closed");
      inputs.push(...x.controls);
      if (x.controls.includes("stop")) job.ok();
      if (job.sent) return new ArrayBuffer(0);
      const cv = document.createElement("canvas");
      cv.width = cv.height = 8;
      cv.getContext("2d").fillRect(0, 0, 8, 8);
      job.sent = true;
      return Uint8Array.from(
        atob(cv.toDataURL("image/jpeg").split(",")[1]),
        (v) => v.charCodeAt(0),
      ).buffer;
    }
    return previous(c, x);
  };
}
simulateForgeDisplay();
