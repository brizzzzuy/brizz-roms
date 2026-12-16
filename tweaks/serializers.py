from core.serializers import clean, file_url


def tweak_dict(t):
    return {
        'name': t.name,
        'description': clean(t.description),
        'icon': file_url(t.icon_image),
        'download_link': clean(t.download_link),
    }
