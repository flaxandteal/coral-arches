from django.core.paginator import Paginator


def get_paginator(total, page, items_per_page):
    """The paginator and its page links, with None where pages are elided (the template shows "...")."""
    paginator = Paginator(range(total), items_per_page)
    pages = [
        number if isinstance(number, int) else None
        for number in paginator.get_elided_page_range(paginator.get_page(page).number, on_each_side=2, on_ends=1)
    ]
    return paginator, pages


if __name__ == '__main__':
    from django.conf import settings
    settings.configure(USE_I18N=False)
    assert get_paginator(0, 1, 10)[1] == [1]
    assert get_paginator(30, 2, 10)[1] == [1, 2, 3]
    assert get_paginator(200, 1, 10)[1] == [1, 2, 3, None, 20]
    assert get_paginator(200, 10, 10)[1] == [1, None, 8, 9, 10, 11, 12, None, 20]
    assert get_paginator(30, 9, 10)[1] == [1, 2, 3]
    print('ok')
