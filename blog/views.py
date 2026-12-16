from django.shortcuts import get_object_or_404, render

from .models import Post
from .serializers import post_dict


def post_list_view(request):
    posts = Post.objects.all()
    return render(request, 'blog/blog.html', {
        'posts': posts,
        'page_data': {'posts': [post_dict(p) for p in posts]},
    })


def post_detail_view(request, slug):
    post = get_object_or_404(Post, slug=slug)
    return render(request, 'blog/blog_detail.html', {
        'post': post,
        'page_data': {'post': post_dict(post)},
    })
