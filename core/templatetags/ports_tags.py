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


@register.filter
def title_lines(value):
    """Split a post title into at most three headline lines:
    'Flashing guide for ziyi' -> ['Flashing', 'guide for', 'ziyi']."""
    words = str(value).split()
    if len(words) <= 3:
        return words
    return [words[0], ' '.join(words[1:-1]), words[-1]]
