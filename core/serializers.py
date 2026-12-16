"""Small helpers that turn model rows into the page-data dicts the
/ports scene scripts read. Placeholder values become None so the pages
never show made-up data."""

PLACEHOLDERS = {'', 'N/A', 'n/a', '-', '—'}


def clean(value):
    if value is None:
        return None
    if isinstance(value, str) and value.strip() in PLACEHOLDERS:
        return None
    return value


def file_url(field):
    return field.url if field else None


def iso(value):
    return value.isoformat() if value else None


def member_dict(m, codename=None):
    return {
        'name': m.name,
        'role': clean(m.role),
        'codename': codename,
        'avatar': file_url(m.avatar),
    }
