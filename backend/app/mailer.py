"""Email notifications.

In Docker every email goes to Mailpit, a local mail catcher (open http://employee.stpl/mail/).
Nothing leaves the computer, which keeps the app fully offline.

Emails are sent in a background thread, after the database commit, so a slow or missing
mail server never slows down or breaks a request: a failure is only logged.
"""
import html
import logging
import smtplib
import threading
from email.message import EmailMessage

from app.config import get_settings

logger = logging.getLogger("ems.mail")

# the last messages, kept in memory: used by the tests (and handy when debugging)
outbox: list[EmailMessage] = []
OUTBOX_SIZE = 200


def _html(paragraphs: list[str], action: tuple[str, str] | None) -> str:
    body = "".join(f'<p style="margin:0 0 14px">{html.escape(p)}</p>' for p in paragraphs)
    if action:
        label, url = action
        body += (
            f'<p style="margin:22px 0"><a href="{html.escape(url)}" style="background:#C94001;color:#fff;'
            f'padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">{html.escape(label)}</a></p>'
        )
    return f"""<!doctype html><html><body style="margin:0;background:#FBF8F4;font-family:Arial,sans-serif;color:#292524">
<div style="max-width:560px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e7e5e4">
<div style="background:linear-gradient(135deg,#EA6020,#C01603);color:#fff;padding:18px 24px;font-weight:700;font-size:16px">
OJI &middot; Employee Management System</div>
<div style="padding:24px;font-size:14px;line-height:1.55">{body}</div>
<div style="padding:14px 24px;background:#F1EFEB;color:#78716c;font-size:12px">
This is an automatic message from the OJI People Portal.</div>
</div></body></html>"""


def send_email(to: str | list[str], subject: str, paragraphs: list[str], action: tuple[str, str] | None = None) -> None:
    """Queue an email. `action` is an optional (button label, url) pair. Call it after db.commit()."""
    settings = get_settings()
    recipients = list(dict.fromkeys([to] if isinstance(to, str) else to))  # unique, keeps order
    if not recipients:
        return

    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = ", ".join(recipients)
    msg["Subject"] = subject
    text = "\n\n".join(paragraphs)
    if action:
        text += f"\n\n{action[0]}: {action[1]}"
    msg.set_content(text + "\n\n-- \nOJI People Portal (automatic message)")
    msg.add_alternative(_html(paragraphs, action), subtype="html")

    outbox.append(msg)
    del outbox[:-OUTBOX_SIZE]

    if not settings.smtp_host:
        logger.info("Email not sent (SMTP_HOST is empty): %s -> %s", subject, msg["To"])
        return
    threading.Thread(target=_deliver, args=(msg,), daemon=True).start()


def _deliver(msg: EmailMessage) -> None:
    settings = get_settings()
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            smtp.send_message(msg)
    except Exception:  # never let email break the app
        logger.exception("Could not send email %r", msg["Subject"])


def link(path: str) -> str:
    return f"{get_settings().app_base_url.rstrip('/')}{path}"
