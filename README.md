# Chaja-Garam

A web-based menu search and comparison service for Naju Bitgaram-dong. Search for menu items (e.g., "Americano") and compare prices, distances, and popularity across nearby cafés and restaurants.

## Features

- **Menu Search**: Partial string search on menu names (e.g., "Ameri" matches "Americano")
- **Sorting Options**: Sort by distance, price, popularity (likes), or alphabetical order
- **User Authentication**: Login/signup required to like menu items
- **Like System**: One like per user per menu item, stored globally in the backend
- **Distance Calculation**: Shows approximate distance from your location using Geolocation API
- **Store Information**: Displays gift card acceptance and discount availability
- **Mobile-First Design**: Responsive layout that works on mobile, tablet, and desktop
- **함께먹기 커뮤니티**: 로그인 후 원하는 메뉴로 모집글을 올리고, 댓글 참여자와 전용 채팅방에서 일정을 확정

## Project Structure

```
.
├── index.html          # Main SPA page
├── together.html       # 함께먹기 탭
├── chat.html           # 모집 종료 후 채팅 페이지
├── styles.css          # All styling (mobile-first)
├── app.js             # Main app logic (UI handlers, search, sorting, rendering)
├── together.js        # 함께먹기 모집/댓글/만료 로직
├── chat.js            # 전용 채팅방 렌더링/로컬 스토리지 동기화
├── api.js             # Supabase API interaction (fetch menus, likes, auth wrappers)
├── auth.js            # Login/signup/session handling (on top of Supabase)
├── config.example.js  # Template for Supabase keys & URLs
├── config.js          # Your actual Supabase config (not committed)
├── data/
│   ├── cafes.json       # Local cafes dataset (id, name, address, lat, lng, gift-card flags)
│   └── menus.json       # Local menus dataset (menu_name, price, cafe_id)
└── README.md          # This file
```

## Setup Instructions

### 1. Clone or Download the Project

Download all project files to a local directory.

### 2. Configure Supabase (Optional for Production)

1. Create a `config.js` file by copying `config.example.js`:
   ```bash
   cp config.example.js config.js
   ```

2. Open `config.js` and replace the placeholder values with your actual Supabase credentials:
   ```javascript
   export const SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";
   export const SUPABASE_ANON_KEY = "YOUR_ANON_KEY";
   ```

   You can find these values in your Supabase project dashboard under Settings > API.

3. **Note**: If `config.js` is not present or contains placeholder values, the app will automatically use the local JSON data files and localStorage for likes (development mode only).

### 3. Set Up Supabase Database

If you're using Supabase, create the following tables in your Supabase project:

#### Users Table (handled by Supabase Auth)
The `users` table is automatically managed by Supabase Auth. No manual creation needed.

#### Cafes Table
```sql
CREATE TABLE cafes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  lat FLOAT NOT NULL,
  lng FLOAT NOT NULL,
  accepts_local_gift_card BOOLEAN DEFAULT false,
  has_discount BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

#### Menus Table
```sql
CREATE TABLE menus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id UUID NOT NULL REFERENCES cafes(id) ON DELETE CASCADE,
  menu_name TEXT NOT NULL,
  price NUMERIC NOT NULL,
  category TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

#### Likes Table
```sql
CREATE TABLE likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  menu_id UUID NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, menu_id)
);
```

#### Row Level Security (RLS) Policies

Enable RLS and set up policies:

```sql
-- Enable RLS on all tables
ALTER TABLE cafes ENABLE ROW LEVEL SECURITY;
ALTER TABLE menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE likes ENABLE ROW LEVEL SECURITY;

-- Cafes: Public read access
CREATE POLICY "Cafes are viewable by everyone" ON cafes
  FOR SELECT USING (true);

-- Menus: Public read access
CREATE POLICY "Menus are viewable by everyone" ON menus
  FOR SELECT USING (true);

-- Likes: Public read access, authenticated users can insert
CREATE POLICY "Likes are viewable by everyone" ON likes
  FOR SELECT USING (true);

CREATE POLICY "Users can insert their own likes" ON likes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own likes" ON likes
  FOR DELETE USING (auth.uid() = user_id);
```

### 4. Run the Application Locally

Since this is a client-side application using ES modules, you need to serve it through a web server (not just open the HTML file directly).

#### Option A: Using Python (if installed)
```bash
# Python 3
python -m http.server 8000

# Python 2
python -m SimpleHTTPServer 8000
```

Then open `http://localhost:8000` in your browser.

#### Option B: Using Node.js (if installed)
```bash
# Install http-server globally (one time)
npm install -g http-server

# Run the server
http-server -p 8000
```

Then open `http://localhost:8000` in your browser.

#### Option C: Using VS Code Live Server
If you're using VS Code, install the "Live Server" extension and right-click on `index.html` > "Open with Live Server".

#### Option D: Using any other static file server
Any static file server will work. The app uses ES modules, so it must be served over HTTP/HTTPS.

### 5. Seed Sample Data (Optional)

If you want to populate your Supabase database with sample data, you can use the `data/cafes.json` and `data/menus.json` files as references. You'll need to insert the data manually through the Supabase dashboard or using SQL.

## Development Mode

If Supabase is not configured (missing `config.js` or placeholder values), the app will:
- Load cafes from `data/cafes.json` and menus from `data/menus.json`
- Join cafes and menus in the frontend into a single list of menu items with attached cafe info
- Store likes in `localStorage` (per browser/device)
- Store 함께먹기 모집글과 채팅 내역도 `localStorage`(`chaja_together_posts_v1`, `chaja_together_chats_v1`)에 보관
- Still function for testing UI and features

**Note**: This is for development only. In production, you should use Supabase for persistent, global data.

## 함께먹기 탭 워크플로

1. **탭 이동**  
   상단 내비게이션의 `함께먹기`를 선택하면 `together.html`이 로드되어 메뉴 데이터(`api.js`)를 활용한 실시간 검색/추천 UI가 표시됩니다.

2. **모집글 작성**  
   - 로그인한 사용자만 모집글을 올릴 수 있습니다. (동일한 모달 기반 로컬 인증을 사용)  
   - 원하는 메뉴를 검색 → 선택하면 가격·카페 정보가 미리보기로 고정됩니다.  
   - 모집 메시지와 유지 시간(최대 6시간)을 지정하면 `localStorage`에 게시물이 저장됩니다.

3. **댓글 & 첨부 메뉴**  
   - 다른 사용자들은 댓글로 참여 의사를 밝힐 수 있으며, 반드시 같은 카페의 메뉴만 첨부할 수 있도록 필터링됩니다.  
   - 댓글을 남긴 사용자는 자동으로 참여자 목록에 포함됩니다.

4. **만료 & 채팅방 생성**  
   - 모집 만료 시간이 지나면 상태가 `종료됨`으로 바뀌고 `chat.html` 전용 방이 생성됩니다.  
   - 게시글 작성자와 댓글 참여자만 입장 버튼이 활성화되며, 채팅 역시 `localStorage` 기반으로 유지됩니다.

5. **채팅 페이지**  
   - `chat.html?room=<id>` 형태로 이동하며, 동기화 타이머(4초)로 다중 탭 업데이트를 감지합니다.  
   - 권한이 없는 사용자는 안내 문구와 함께 입력창이 비활성화됩니다.

## Browser Compatibility

- Modern browsers that support ES6+ modules
- Geolocation API support (optional, app works without it)
- LocalStorage support (for development mode)

## Features in Detail

### Search
- Partial string matching (case-insensitive)
- Live search with 300ms debounce
- Search button and Enter key support

### Sorting
- **Distance**: Nearest first (requires location permission)
- **Price**: Low to high
- **Popularity**: Most liked first
- **Alphabetical**: By menu name

### Authentication
- Email/password signup and login
- Session persistence
- Modal-based UI

### Likes
- One like per user per menu item
- Global like counts shared across all users
- Visual feedback (heart icon changes)
- Requires authentication

### Distance
- Calculated using Haversine formula
- Shows distance in kilometers (1 decimal place)
- Falls back to "-- km" if location is unavailable

## Troubleshooting

### "Supabase config not found" message
This is normal if you haven't set up `config.js`. The app will use local JSON data files.

### Location permission denied
The app will still work, but distance sorting will be disabled and distances will show as "-- km".

### CORS errors
Make sure you're serving the app through a web server, not opening the HTML file directly.

### Module import errors
Ensure your server supports ES modules and that all file paths are correct.

## License

This is a prototype project for educational purposes.

## Support

For issues or questions, please refer to the project documentation or contact the development team.

