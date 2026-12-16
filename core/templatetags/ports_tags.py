from django import template

register = template.Library()


@register.filter
def first_word(value):
    """'Xiaomi 13 Lite' -> 'Xiaomi' (first headline line)."""
    return str(value).split(' ', 1)[0]


@register.filter
def rest_words(value):
    """'Xiaomi 13 Lite' -> '13 Lite' (second headline line, may be empty)."""
    parts = str(value).split(' ', 1)
    return parts[1] if len(parts) > 1 else ''
