from core.serializers import file_url, iso


def post_dict(p):
    return {
        'title': p.title,
        'slug': p.slug,
        'featured_image': file_url(p.featured_image),
        'author': p.author.get_username() if p.author_id else None,
        'date': iso(p.created_on.date()) if p.created_on else None,
    }
