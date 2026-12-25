const start = document.getElementById("start");

start.addEventListener("click", async () => {
  start.disabled = true;
  try {
    const response = await fetch("/api/rooms", { method: "POST" });
    if (!response.ok) throw new Error(response.status);
    location.href = `/call/${(await response.json()).code}/child`;
  } catch (error) {
    console.error(error);
    start.disabled = false;
    document.getElementById("problem").textContent = "Couldn't start a call. Try again in a moment.";
  }
});
