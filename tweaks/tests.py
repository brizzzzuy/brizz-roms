from django.test import TestCase

from core.testing import page_data
from tweaks.models import Tweak


class TweaksPageTests(TestCase):
    def test_empty_list(self):
        html = self.client.get('/ports/tweaks/').content.decode()
        self.assertIn('static/ports/tweaks/scene.js', html)
        self.assertIn('<p class="empty-copy" role="status">No tweaks or modules available.</p>', html)

    def test_tweak_download_link(self):
        Tweak.objects.create(name='Leica Camera 6 universal APK', description='Ported from Xiaomi 15 Ultra.',
                             download_link='https://example.org/leica.apk')
        response = self.client.get('/ports/tweaks/')
        html = response.content.decode()
        self.assertIn('href="https://example.org/leica.apk"', html)
        self.assertIn('Ported from Xiaomi 15 Ultra.', html)
        self.assertEqual(page_data(response)['tweaks'][0]['name'], 'Leica Camera 6 universal APK')
