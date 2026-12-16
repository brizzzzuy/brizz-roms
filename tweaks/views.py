from django.shortcuts import render

from .models import Tweak
from .serializers import tweak_dict


def tweak_list_view(request):
    tweaks = Tweak.objects.all()
    return render(request, 'tweaks/tweak_list.html', {
        'tweaks': tweaks,
        'page_data': {'tweaks': [tweak_dict(t) for t in tweaks]},
    })
