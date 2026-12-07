/** Replaces the page with a message when the game cannot start. */
export function showFatal(message: string) {
    const p = document.createElement("p");
    p.setAttribute("role", "alert");
    p.className = "fatal";
    p.textContent = message;
    document.body.replaceChildren(p);
}
