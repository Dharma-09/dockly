"""Saved destinations for Control Deck app buttons."""
import re
from urllib.parse import urlencode

GMAIL = "https://mail.google.com/"
TEAMVIEWER = "TeamViewer"
SELECT_TEAMVIEWER_DEVICE = "teamviewer-account"
MENU_TITLES = {"gmail": "Gmail accounts", "teamviewer": "TeamViewer favorites", "whatsapp": "WhatsApp favorites"}
GROUPS = tuple(MENU_TITLES)


def teamviewer_id(value):
    if type(value) is int:
        value = str(value)
    if not isinstance(value, str):
        return None
    digits = re.sub(r"[\s-]", "", value)
    return digits if re.fullmatch(r"[0-9]{6,12}", digits) else None


def whatsapp_number(value):
    digits = re.sub(r"[\s().-]", "", value).removeprefix("+")
    return digits if re.fullmatch(r"[1-9][0-9]{6,14}", digits) else None


def group_for(action):
    kind = action.get("kind")
    value = action.get("value", "").lower().rstrip("/")
    if kind in GROUPS:
        return kind
    if kind == "url" and value in {GMAIL.rstrip("/"), GMAIL + "mail"}:
        return "gmail"
    if kind == "app" and value in {"teamviewer", "com.teamviewer.teamviewer", "teamviewer10:"}:
        return "teamviewer"
    return None


def menu_for(action, shortcuts):
    group = group_for(action)
    if not group:
        return {}
    choices = [{"id": item["id"], "label": item["label"]} for item in shortcuts.get(group, [])]
    if group == "gmail":
        choices.append({"id": "choose-account", "label": "Google account chooser"})
    elif group == "teamviewer":
        choices.insert(0, {"id": SELECT_TEAMVIEWER_DEVICE, "label": "Open TeamViewer"})
    return {"menu": choices, "menu_title": MENU_TITLES[group], "shortcut_group": group}


def resolve(action, shortcuts, choice=None):
    group = group_for(action)
    if choice is None:
        if action.get("kind") == "gmail":
            return {"kind": "url", "value": GMAIL}
        if action.get("kind") == "teamviewer":
            return {"kind": "app", "value": TEAMVIEWER}
        if action.get("kind") == "whatsapp":
            return {"kind": "whatsapp", "value": ""}
        return action
    if group == "gmail" and choice == "choose-account":
        return {"kind": "url", "value": "https://accounts.google.com/AccountChooser?" + urlencode({"continue": GMAIL})}
    if group == "teamviewer" and choice == SELECT_TEAMVIEWER_DEVICE:
        return {"kind": "app", "value": TEAMVIEWER}
    for item in shortcuts.get(group, []):
        if item["id"] != choice:
            continue
        if group == "gmail":
            return {"kind": "url", "value": GMAIL + "mail/?" + urlencode({"authuser": item["target"]})}
        if group == "whatsapp":
            return {"kind": "whatsapp", "value": item["target"]}
        return {"kind": "app", "value": "teamviewer10://control?device=" + item["target"]}
    return None
