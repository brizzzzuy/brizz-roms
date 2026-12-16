from django.contrib.auth.models import User
from django.test import TestCase

from blog.models import Post
from core.testing import page_data


def make_post(**kw):
    base = dict(title='Flashing guide for ziyi', slug='flashing-guide-for-ziyi', content='Hello')
    base.update(kw)
    author = User.objects.get_or_create(username='brizz')[0]
    return Post.objects.create(author=author, **base)


class BlogPagesTests(TestCase):
    def test_empty_blog_shows_empty_copy(self):
        html = self.client.get('/ports/blog/').content.decode()
        self.assertIn('static/ports/blog/scene.js', html)
        self.assertIn('<p class="empty-copy" role="status">No posts yet.</p>', html)

    def test_list_links_every_post(self):
        make_post()
        html = self.client.get('/ports/blog/').content.decode()
        self.assertIn('href="/ports/blog/flashing-guide-for-ziyi/"', html)
        self.assertIn('data-transfer="proof-flashing-guide-for-ziyi">F</span>', html)

    def test_post_content_escaped_with_paragraphs(self):
        make_post(content='Line one\n\n<script>x</script>')
        html = self.client.get('/ports/blog/flashing-guide-for-ziyi/').content.decode()
        self.assertIn('<p>Line one</p>', html)
        self.assertIn('&lt;script&gt;x&lt;/script&gt;', html)
        self.assertIn('static/ports/blog/post/scene.js', html)

    def test_post_title_split_into_lines(self):
        make_post()
        html = self.client.get('/ports/blog/flashing-guide-for-ziyi/').content.decode()
        self.assertIn('<span class="line" aria-hidden="true">guide for</span>', html)
        self.assertEqual(page_data(self.client.get('/ports/blog/flashing-guide-for-ziyi/'))['post']['author'], 'brizz')
