
/* ARK_NOTEBOOK_INNER_SCROLL_V54 */

(() => {
    "use strict";

    if (window.ARKNotebookInnerScrollV54) return;

    const root = document.getElementById(
        "arkNotebookV2"
    );

    if (!root) return;

    window.ARKNotebookInnerScrollV54 = true;

    let current = null;
    let scheduled = false;

    function hideOldNavigation() {
        document.querySelectorAll(
            ".ark53-nav"
        ).forEach(el => el.remove());
    }

    function visible(element) {
        return !!element &&
            element.isConnected &&
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility
                !== "hidden";
    }

    function chooseScrollArea(cards) {
        const editorHost = cards[0].closest(
            ".nb-editor-host"
        );

        if (
            editorHost &&
            cards.every(
                card => editorHost.contains(card)
            )
        ) {
            return editorHost;
        }

        let group = cards[0].parentElement;

        while (
            group &&
            group !== root &&
            !cards.every(
                card => group.contains(card)
            )
        ) {
            group = group.parentElement;
        }

        if (!group || group === root) {
            return null;
        }

        if (
            group.classList.contains(
                "ark53-cell"
            )
        ) {
            return group.parentElement;
        }

        return group;
    }

    function scan() {
        scheduled = false;

        hideOldNavigation();

        const cards = [
            ...root.querySelectorAll(
                ".ark53-cell"
            )
        ].filter(visible);

        const area = cards.length
            ? chooseScrollArea(cards)
            : null;

        if (current && current !== area) {
            current.classList.remove(
                "ark54-scroll-area"
            );

            current.style.removeProperty(
                "--ark54-scroll-height"
            );

            current = null;
        }

        if (!area || !visible(area)) {
            return;
        }

        current = area;

        area.classList.add(
            "ark54-scroll-area"
        );

        const top = area.getBoundingClientRect().top;

        if (
            top >= 0 &&
            top < window.innerHeight
        ) {
            const available = Math.max(
                300,
                Math.min(
                    1000,
                    window.innerHeight - top - 80
                )
            );

            area.style.setProperty(
                "--ark54-scroll-height",
                Math.round(available) + "px"
            );
        }
    }

    function schedule() {
        if (scheduled) return;

        scheduled = true;
        requestAnimationFrame(scan);
    }

    new MutationObserver(records => {
        if (
            records.some(record =>
                [
                    ...record.addedNodes,
                    ...record.removedNodes
                ].some(node =>
                    node.nodeType === 1 &&
                    !node.classList?.contains(
                        "CodeMirror-line"
                    )
                )
            )
        ) {
            schedule();
        }
    }).observe(
        root,
        {
            childList: true,
            subtree: true
        }
    );

    window.addEventListener(
        "resize",
        schedule,
        { passive: true }
    );

    root.addEventListener(
        "click",
        schedule,
        { passive: true }
    );

    document.addEventListener(
        "visibilitychange",
        () => {
            if (!document.hidden) {
                schedule();
            }
        }
    );

    schedule();
    setTimeout(schedule, 350);
})();
