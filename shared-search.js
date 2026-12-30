// SearchHub: share the main searchbar text across pages and browser tabs.
(() => {
    const KEY = 'searchhub-shared-query';
    const SELECTOR = [
        '#bookmarks-search-input', // Bookmarks
        '#search-input',           // Search
        '#srchQueryInput',         // Advanced
        '#lex-b-all',              // LexSearch (BAILII)
        '#lex-l-query',            // LexSearch (legislation)
        '#kw-all',                 // X Search
        '#subsSearch'              // SubSearch (filters the saved searches)
    ].join(',');

    let query = '';
    try { query = localStorage.getItem(KEY) || ''; } catch (err) { /* storage unavailable */ }

    const seen = new WeakMap(); // last value each box was known to hold
    const boxes = () => document.querySelectorAll(SELECTOR);

    function fill(box) {
        seen.set(box, query);
        if (box.value === query) return;
        box.value = query;
        // Lets each page update its preview or results
        box.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function share(value, save = true) {
        query = value;
        if (save) try { localStorage.setItem(KEY, query); } catch (err) { /* ignore */ }
        boxes().forEach(fill);
    }

    // Typing
    document.addEventListener('input', e => {
        if (e.isTrusted && e.target.matches(SELECTOR)) share(e.target.value);
    });

    // Buttons that change a box directly (quick chips, history, Clear, Reset)
    document.addEventListener('click', () => setTimeout(() => {
        const changed = [...boxes()].find(box => seen.has(box) && box.value !== seen.get(box));
        if (changed) share(changed.value);
    }));

    // Other browser tabs
    window.addEventListener('storage', e => {
        if (e.key === KEY || e.key === null) share(e.newValue || '', false);
    });

    // Bookmarks loads an external script before it starts listening, so
    // send its box the text again once that page's scripts have run
    document.addEventListener('load', e => {
        if (e.target.tagName !== 'SCRIPT') return;
        setTimeout(() => {
            const box = document.getElementById('bookmarks-search-input');
            if (box && box.value) box.dispatchEvent(new Event('input', { bubbles: true }));
        });
    }, true);

    // Pages load lazily, so fill each box when it first appears
    new MutationObserver(() => {
        boxes().forEach(box => { if (!seen.has(box)) fill(box); });
    }).observe(document.getElementById('viewport'), { childList: true, subtree: true });
})();