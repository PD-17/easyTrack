"""Keep a copy of the user's entries in their own browser, so a server restart doesn't lose them."""
import streamlit as st

# The browser remembers its own visitor ID and one list of entries per ID. Nothing else can read them.
JS = """
export default function({ data, setTriggerValue }) {
    const list = (id) => "food-log-" + id;
    try {
        if (data.entries === null) {
            const id = (data.is_new && localStorage.getItem("food-log-visitor")) || data.visitor;
            setTriggerValue("found", { visitor: id, entries: JSON.parse(localStorage.getItem(list(id)) || "[]") });
        } else {
            localStorage.setItem(list(data.visitor), JSON.stringify(data.entries));
            if (!localStorage.getItem("food-log-visitor")) localStorage.setItem("food-log-visitor", data.visitor);
        }
    } catch (error) {  // private windows can block storage
        if (data.entries === null) setTriggerValue("found", { visitor: data.visitor, entries: [] });
    }
}
"""
_component = st.components.v2.component("browser_copy", js=JS)


def read(visitor, is_new):
    """What this browser kept: {"visitor", "entries"}, or None until it has answered."""
    return _component(key="browser-copy", data={"visitor": visitor, "is_new": is_new, "entries": None},
                      on_found_change=lambda: None).found


def write(visitor, entries):
    _component(key="browser-copy", data={"visitor": visitor, "is_new": False, "entries": entries},
               on_found_change=lambda: None)
