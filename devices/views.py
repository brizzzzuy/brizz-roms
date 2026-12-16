from django.shortcuts import get_object_or_404, render

from .models import Device
from .serializers import build_dict, device_dict


def device_list_view(request):
    brand_filter = request.GET.get('brand', 'All')
    brands = Device.objects.values_list('brand', flat=True).distinct().order_by('brand')
    if brand_filter == 'All':
        devices = Device.objects.all().order_by('name')
    else:
        devices = Device.objects.filter(brand=brand_filter).order_by('name')
    return render(request, 'devices/device_list.html', {
        'devices': devices,
        'brands': brands,
        'selected_brand': brand_filter,
        'page_data': {'devices': [device_dict(d) for d in devices]},
    })


def device_detail_view(request, codename):
    device = get_object_or_404(Device, codename=codename)
    builds = device.builds.all().order_by('-release_date')
    return render(request, 'devices/device_detail.html', {
        'device': device,
        'builds': builds,
        'latest_build': builds.first(),
        'page_data': {
            'device': device_dict(device),
            'builds': [build_dict(b) for b in builds],
        },
    })
