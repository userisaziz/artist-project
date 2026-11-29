"""`api_router` (/api/v1): every domain's routers. Each /artists/me… router comes before the directory,
otherwise "me" would be read as an artist id."""

from fastapi import APIRouter

from app.artist import admin_router as artist_admin
from app.artist import router as artist
from app.artist import schedule_router as artist_schedule
from app.artist_directory import admin_router as artist_directory_admin
from app.auth import router as auth
from app.booking import admin_router as admin_bookings
from app.booking import artist_router as artist_bookings
from app.booking import router as bookings
from app.catalog import admin_router as catalog_admin
from app.catalog import router as catalog
from app.chat import admin_router as chat_admin
from app.chat import artist_router as artist_chat
from app.chat import router as chat
from app.customer import admin_router as customer_admin
from app.directory import router as directory
from app.feed import admin_router as feed_admin
from app.feed import artist_router as artist_feed
from app.feed import follower_router as feed_followers
from app.feed import router as feed
from app.notification import admin_router as notification_admin
from app.notification import router as notifications
from app.platform import admin_router as platform_admin
from app.quote import artist_router as artist_quotes
from app.quote import router as quotes
from app.report import admin_router as report_admin
from app.requirement import admin_router as requirement_admin
from app.requirement import router as requirement
from app.review import admin_router as admin_reviews
from app.review import artist_router as artist_reviews
from app.saved import router as saved
from app.shop import admin_router as shop_admin
from app.shop import artist_router as artist_shop
from app.shop import router as shop
from app.subcategory_request import admin_router as subcategory_request_admin
from app.support import admin_router as support_admin
from app.support import router as support
from app.upload import router as upload
from app.user import router as user

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(user.router)
api_router.include_router(catalog.router)
api_router.include_router(upload.router)
api_router.include_router(artist.router)
api_router.include_router(artist_schedule.router)
api_router.include_router(artist_bookings.router)
api_router.include_router(artist_reviews.router)
api_router.include_router(artist_chat.router)
api_router.include_router(artist_chat.enquiry_router)
api_router.include_router(artist_feed.router)
api_router.include_router(feed_followers.router)
api_router.include_router(artist_shop.router)
api_router.include_router(artist_quotes.router)
api_router.include_router(requirement.router)
api_router.include_router(directory.router)  # after every /artists/me router: "me" isn't an artist id
api_router.include_router(bookings.router)
api_router.include_router(quotes.router)
api_router.include_router(chat.router)
api_router.include_router(feed.router)
api_router.include_router(notifications.router)
api_router.include_router(saved.router)
api_router.include_router(artist_directory_admin.router)  # before artist_admin: /directory isn't an id
api_router.include_router(artist_admin.router)
api_router.include_router(admin_bookings.router)
api_router.include_router(admin_reviews.router)
api_router.include_router(catalog_admin.router)
api_router.include_router(customer_admin.router)
api_router.include_router(support.router)
api_router.include_router(support_admin.router)
api_router.include_router(report_admin.router)
api_router.include_router(platform_admin.router)
api_router.include_router(notification_admin.router)
api_router.include_router(feed_admin.router)
api_router.include_router(chat_admin.router)
api_router.include_router(subcategory_request_admin.router)
api_router.include_router(shop.router)
api_router.include_router(shop_admin.router)
api_router.include_router(requirement_admin.router)
