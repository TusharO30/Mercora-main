import http from './http';

export interface ApiResponse<T = any> {
  data: T;
  status: number;
}

const apiClient = {
  get: async <T = any>(path: string, config?: any): Promise<ApiResponse<T>> => {
    const data = await http.get<T>(path, { params: config?.params, headers: config?.headers });
    return { data, status: 200 };
  },
  post: async <T = any>(path: string, body?: any, config?: any): Promise<ApiResponse<T>> => {
    const data = await http.post<T>(path, body, { params: config?.params, headers: config?.headers });
    return { data, status: 200 };
  },
  put: async <T = any>(path: string, body?: any, config?: any): Promise<ApiResponse<T>> => {
    const data = await http.put<T>(path, body, { params: config?.params, headers: config?.headers });
    return { data, status: 200 };
  },
  delete: async <T = any>(path: string, config?: any): Promise<ApiResponse<T>> => {
    const data = await http.delete<T>(path, { params: config?.params, headers: config?.headers });
    return { data, status: 200 };
  },
};

export default apiClient;
